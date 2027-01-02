const { Op } = require('sequelize');
const {
  sequelize, ExamPaper, ExamPaperCopy, ExamQuestionPaper, ExamMark, ExamCandidate, Enrollment, Student, ClassGroup, Subject,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const { findExam } = require('../utils/examRules');
const { exclusionsOf, keepIn } = require('../utils/exclusions');
const { normalSerial } = require('../utils/serialNo');

// Question papers answered ON the paper (step 74, client: Nursery and the small classes).
//   - exam_papers.answer_on_paper says which papers; the exam office ticks the classes.
//   - every printed copy of an approved set is a row of exam_paper_copies with its own serial
//     number (Q00121) and page count; no student name is printed.
//   - the serial number takes the place of the answer sheet number: exam_marks.answer_sheet_no.
//     That is the ONLY place that says whose copy it is, so "used" is always read from there.

// Map paperId -> [{ id, serialNo, pages, setId, setLabel, enrollmentId, student, rollNo }] in
// serial order; enrollmentId null = not given to anyone yet.
const copiesOf = async (paperIds, { transaction } = {}) => {
  const out = new Map(paperIds.map((id) => [id, []]));
  if (!paperIds.length) return out;
  const [copies, marks] = await Promise.all([
    ExamPaperCopy.findAll({
      where: { exam_paper_id: paperIds, serial_no: { [Op.ne]: null } },
      include: [{ model: ExamQuestionPaper, as: 'questionPaper', attributes: ['id', 'set_label'] }],
      order: [['id', 'ASC']], transaction,
    }),
    ExamMark.findAll({
      where: { exam_paper_id: paperIds, answer_sheet_no: { [Op.ne]: null } }, attributes: ['exam_paper_id', 'enrollment_id', 'answer_sheet_no'],
      include: [{ model: Enrollment, as: 'enrollment', attributes: ['id', 'section_id'], include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'gender'] }] }],
      transaction,
    }),
  ]);
  const owner = new Map(marks.map((m) => [`${m.exam_paper_id}|${String(m.answer_sheet_no).toUpperCase()}`, m]));
  for (const c of copies) {
    const m = owner.get(`${c.exam_paper_id}|${c.serial_no}`);
    out.get(c.exam_paper_id)?.push({
      id: c.id, serialNo: c.serial_no, pages: c.pages, setId: c.question_paper_id, setLabel: c.questionPaper?.set_label ?? null,
      enrollmentId: m?.enrollment_id ?? null, sectionId: m?.enrollment?.section_id ?? null, student: m?.enrollment?.student?.full_name ?? null,
    });
  }
  return out;
};

// The copy behind a serial number given to a student of this paper; its row is locked inside the
// transaction, so one copy can never go to two students at the same time.
const claimCopy = async (paper, enrollmentId, value, transaction) => {
  const serial = normalSerial(value);
  const copy = serial && await ExamPaperCopy.findOne({
    where: { exam_paper_id: paper.id, serial_no: serial }, transaction, ...(transaction ? { lock: transaction.LOCK.UPDATE } : {}),
  });
  if (!copy) throw new ApiError(422, `${String(value).trim()} is not a serial number printed for this paper`);
  const other = await ExamMark.findOne({
    where: { exam_paper_id: paper.id, answer_sheet_no: serial, enrollment_id: { [Op.ne]: enrollmentId } },
    include: [{ model: Enrollment, as: 'enrollment', attributes: ['id'], include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'gender'] }] }],
    transaction,
  });
  if (other) throw new ApiError(409, `Serial number ${serial} is already given to ${other.enrollment?.student?.full_name ?? 'another student'}`);
  return copy;
};

// Students who sit the paper (every section of the class, without those left out of the exam).
const sittersOf = async (exam, classGroupId) => keepIn(await Enrollment.findAll({
  where: { campus_id: exam.campus_id, session_id: exam.session_id, class_group_id: classGroupId, status: STUDIED_SESSION },
  attributes: ['id', 'class_group_id', 'section_id', 'student_id'],
}), await exclusionsOf(exam.id)).length;

// A new paper on the date sheet answers on the paper when its class does: every written paper
// the class already has in this exam, else the class level's papers in the campus's latest exam.
const onPaperDefault = async (exam, classGroupId, { transaction } = {}) => {
  const all = (rows) => rows.length > 0 && rows.every((r) => r.answer_on_paper);
  const own = await ExamPaper.findAll({ where: { exam_id: exam.id, class_group_id: classGroupId, paper_mode: 'written' }, attributes: ['id', 'answer_on_paper'], transaction });
  if (own.length) return all(own);
  const cls = await ClassGroup.findByPk(classGroupId, { attributes: ['id', 'level', 'campus_id'], transaction });
  if (!cls) return false;
  const last = await ExamPaper.findAll({
    where: { exam_id: { [Op.ne]: exam.id }, paper_mode: 'written' }, attributes: ['id', 'exam_id', 'answer_on_paper'],
    include: [{ model: ClassGroup, as: 'classGroup', required: true, attributes: [], where: { campus_id: cls.campus_id, level: cls.level } }],
    order: [['exam_id', 'DESC']], transaction,
  });
  return all(last.filter((p) => p.exam_id === last[0]?.exam_id));
};

// The exam office ticks which papers are answered on the paper: items [{ paperId, on }].
const setAnswerOnPaper = async (campusId, examId, items) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: this cannot change any more');
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id, id: items.map((i) => i.paperId) },
    include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }, { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] }],
  });
  const byId = new Map(papers.map((p) => [p.id, p]));
  if (items.some((i) => !byId.has(i.paperId))) throw new ApiError(422, 'A paper is not on this exam\'s date sheet');
  const change = items.filter((i) => Boolean(byId.get(i.paperId).answer_on_paper) !== Boolean(i.on));
  const label = (p) => `${p.classGroup?.name ?? ''} ${p.subject?.name ?? ''}`.trim();
  await sequelize.transaction(async (transaction) => {
    for (const i of change) {
      const p = byId.get(i.paperId);
      if (i.on && p.paper_mode === 'oral') throw new ApiError(422, `${label(p)} is an oral paper: nothing is written on it`);
      if (i.on && await ExamMark.count({ where: { exam_paper_id: p.id, answer_sheet_no: { [Op.ne]: null } }, transaction })) {
        throw new ApiError(409, `${label(p)}: answer sheet numbers are already given, it stays with separate answer sheets`);
      }
      if (!i.on && await ExamPaperCopy.count({ where: { exam_paper_id: p.id }, transaction })) {
        throw new ApiError(409, `${label(p)}: copies with serial numbers are printed. Delete the unused copies first (Paper making → the set → Copies).`);
      }
      await p.update({ answer_on_paper: Boolean(i.on) }, { transaction });
    }
  });
  return { changed: change.length };
};

// Everything the Copies window shows for one set.
const copiesView = async ({ qp, paper, exam }) => {
  const all = (await copiesOf([paper.id])).get(paper.id);
  const rolls = new Map((await ExamCandidate.findAll({
    where: { exam_id: exam.id, enrollment_id: all.map((c) => c.enrollmentId).filter(Boolean) }, attributes: ['enrollment_id', 'roll_no'], raw: true,
  })).map((r) => [r.enrollment_id, r.roll_no]));
  const mine = all.filter((c) => c.setId === qp.id).map((c) => ({ ...c, rollNo: rolls.get(c.enrollmentId) ?? null }));
  return {
    answerOnPaper: Boolean(paper.answer_on_paper),
    approved: qp.status === 'approved',
    published: exam.status === 'published',
    students: await sittersOf(exam, paper.class_group_id),
    madeForPaper: all.length, // every set of this paper
    copies: mine,
  };
};

const assertPrintable = ({ qp, paper, exam }, { again = false } = {}) => {
  if (!paper.answer_on_paper) throw new ApiError(409, 'This paper uses separate answer sheets: choose "Answer on the question paper" for it first');
  if (qp.status !== 'approved') throw new ApiError(409, 'Approve the paper first: copies with serial numbers are printed only from an approved paper');
  if (!again && exam.status === 'published') throw new ApiError(409, 'Results are published: no new copies');
};

// New copies: `count` rows, serial numbers from their ids (so a number is never used twice).
const makeCopies = async (ctx, { count, pages }, userId) => {
  assertPrintable(ctx);
  const { qp, paper } = ctx;
  const made = await sequelize.transaction(async (transaction) => {
    await ExamQuestionPaper.findByPk(qp.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (await ExamPaperCopy.count({ where: { question_paper_id: qp.id }, transaction }) + count > 1000) throw new ApiError(422, 'At most 1000 copies of one set');
    await ExamPaperCopy.bulkCreate(Array.from({ length: count }, () => ({
      exam_paper_id: paper.id, question_paper_id: qp.id, serial_no: null, pages, made_by: userId,
    })), { transaction });
    const fresh = await ExamPaperCopy.findAll({ where: { question_paper_id: qp.id, serial_no: null }, attributes: ['id'], raw: true, transaction });
    await sequelize.query(
      "UPDATE exam_paper_copies SET serial_no = CONCAT('Q', LPAD(id, GREATEST(5, CHAR_LENGTH(id)), '0')) WHERE question_paper_id = ? AND serial_no IS NULL",
      { replacements: [qp.id], transaction },
    );
    return fresh.map((r) => r.id);
  });
  return { ...(await copiesView(ctx)), made };
};

// Printed again: the same serial numbers. When the paper now takes another number of pages (another
// browser), the copies take it too, so the page check of the upload follows the printed paper.
const reprintCopies = async (ctx, { copyIds, pages }) => {
  assertPrintable(ctx, { again: true });
  const rows = await ExamPaperCopy.findAll({ where: { id: copyIds, question_paper_id: ctx.qp.id } });
  if (rows.length !== new Set(copyIds).size) throw new ApiError(422, 'A copy is not of this set');
  await ExamPaperCopy.update({ pages }, { where: { id: copyIds } });
  return copiesView(ctx);
};

// Copies not given to a student yet are deleted (spare or wrong prints); their numbers are not used again.
const removeUnusedCopies = async (ctx) => {
  if (ctx.exam.status === 'published') throw new ApiError(409, 'Results are published: the copies stay');
  const free = (await copiesOf([ctx.paper.id])).get(ctx.paper.id).filter((c) => c.setId === ctx.qp.id && !c.enrollmentId).map((c) => c.id);
  if (!free.length) throw new ApiError(409, 'Every copy of this set is given to a student');
  await ExamPaperCopy.destroy({ where: { id: free } });
  return { ...(await copiesView(ctx)), removed: free.length };
};

// Pages the checked copy of a student must have on such a paper: the pages of their own copy; no
// number yet = the pages every copy has (null when sets differ or none is printed).
const paperPagesFor = (copies, serialNo) => {
  const own = serialNo && copies.find((c) => c.serialNo === String(serialNo).toUpperCase());
  if (own) return own.pages;
  const sizes = [...new Set(copies.map((c) => c.pages))];
  return sizes.length === 1 ? sizes[0] : null;
};

module.exports = {
  copiesOf, claimCopy, onPaperDefault, setAnswerOnPaper, copiesView, makeCopies, reprintCopies, removeUnusedCopies, paperPagesFor,
};
