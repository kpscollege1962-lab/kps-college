const { Op } = require('sequelize');
const {
  sequelize, ExamFine, ExamPaper, ExamMark, ExamCandidate, ClassGroup, Section, Subject, Enrollment, Student, User,
} = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const ApiError = require('../../../utils/ApiError');
const { findExam } = require('../utils/examRules');
const { exclusionsOf, keepIn } = require('../utils/exclusions');
const { money } = require('../../fees/utils/feeMath');
const { addOtherIncome, defaultAccount } = require('../../finance/services/ledger.service');
const { localToday } = require('../../rota/utils/localDate');

// The fines of an examination (step 38): a record per student and reason (absent from a paper,
// late, duplicate admit card, misconduct, lost answer sheet, other). Collected into the campus cash
// book as "Exam fine" other income (reference EXF-<id>, one transaction, the fine row locked) or
// waived with a reason (Campus Admin / admins). Only an unpaid fine entered by mistake may be
// removed; paid and waived fines stay on record.
const KIND_LABEL = {
  absent: 'Absent from the paper', late: 'Late for the paper', admit_card: 'Duplicate admit card',
  misconduct: 'Misconduct / unfair means', answer_sheet: 'Lost / extra answer sheet', other: 'Other',
};
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : null);

const INCLUDE = [
  {
    model: Enrollment, as: 'enrollment', attributes: ['id', 'class_group_id', 'section_id', 'class_no', 'student_id'],
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
  },
  { model: ExamPaper, as: 'paper', attributes: ['id', 'paper_date'], include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }] },
];

const fineDto = (f, rollOf = new Map(), users = new Map()) => ({
  id: f.id,
  enrollmentId: f.enrollment_id,
  rollNo: rollOf.get(f.enrollment_id) ?? null,
  student: f.enrollment?.student ? {
    id: f.enrollment.student.id, fullName: f.enrollment.student.full_name, fatherName: f.enrollment.student.father_name, grNo: f.enrollment.student.gr_no,
  } : null,
  classGroupId: f.enrollment?.class_group_id ?? null,
  className: f.enrollment?.classGroup?.name ?? null,
  level: f.enrollment?.classGroup?.level ?? null,
  sectionName: f.enrollment?.section?.name ?? null,
  kind: f.kind,
  kindLabel: KIND_LABEL[f.kind],
  paperId: f.exam_paper_id,
  subject: f.paper?.subject?.name ?? null,
  paperDate: f.paper?.paper_date ? String(f.paper.paper_date).slice(0, 10) : null,
  note: f.note,
  amount: money(f.amount),
  onFeeCard: Boolean(f.on_fee_card),
  status: f.status,
  paidOn: f.paid_on ? String(f.paid_on).slice(0, 10) : null,
  receivedBy: users.get(f.received_by) ?? null,
  waivedBy: users.get(f.waived_by) ?? null,
  waiveReason: f.waive_reason,
  createdBy: users.get(f.created_by) ?? null,
  createdAt: f.createdAt,
});

const usersOf = async (rows) => {
  const ids = [...new Set(rows.flatMap((f) => [f.received_by, f.waived_by, f.created_by]).filter(Boolean))];
  if (!ids.length) return new Map();
  const users = await User.findAll({ where: { id: ids }, attributes: ['id', 'first_name', 'last_name', 'gender'] });
  return new Map(users.map((u) => [u.id, userName(u)]));
};

const rollsOf = async (exam, enrollmentIds) => new Map((enrollmentIds.length
  ? await ExamCandidate.findAll({ where: { exam_id: exam.id, enrollment_id: enrollmentIds }, attributes: ['enrollment_id', 'roll_no'], raw: true })
  : []).map((c) => [c.enrollment_id, c.roll_no]));

const listFines = async (campusId, examId, { status, classGroupId, q } = {}) => {
  const exam = await findExam(campusId, examId);
  const where = { exam_id: exam.id, campus_id: campusId };
  if (status) where.status = status;
  let rows = await ExamFine.findAll({ where, include: INCLUDE, order: [['createdAt', 'ASC'], ['id', 'ASC']] });
  if (classGroupId) rows = rows.filter((f) => f.enrollment?.class_group_id === classGroupId);
  const [rollOf, users] = await Promise.all([rollsOf(exam, [...new Set(rows.map((f) => f.enrollment_id))]), usersOf(rows)]);
  let fines = rows.map((f) => fineDto(f, rollOf, users));
  if (q?.trim()) {
    const t = q.trim().toLowerCase();
    fines = fines.filter((f) => [f.student?.fullName, f.student?.grNo, f.rollNo, f.student?.fatherName].some((x) => String(x ?? '').toLowerCase().includes(t)));
  }
  const sum = (s) => money(fines.filter((f) => !s || f.status === s).reduce((a, f) => a + f.amount, 0));
  return {
    fines,
    kinds: Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label })),
    totals: { count: fines.length, total: sum(null), unpaid: sum('unpaid'), paid: sum('paid'), waived: sum('waived') },
  };
};

const studentsOfExam = async (exam, ids) => {
  const classIds = (await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true })).map((r) => r.class_group_id);
  return Enrollment.findAll({ where: { id: ids, campus_id: exam.campus_id, session_id: exam.session_id, class_group_id: classIds }, attributes: ['id', 'class_group_id', 'section_id'] });
};

// One reason + amount for one or more students (a paper optional: which paper it was about).
const addFines = async (campusId, examId, userId, { enrollmentIds, kind, amount, note, paperId, onFeeCard }) => {
  const exam = await findExam(campusId, examId);
  const ids = [...new Set(enrollmentIds.map(Number))];
  const found = await studentsOfExam(exam, ids);
  if (found.length !== ids.length) throw new ApiError(422, 'A chosen student is not in a class of this exam');
  if (!(Number(amount) > 0)) throw new ApiError(422, 'Enter the fine amount');
  if (paperId) {
    const paper = await ExamPaper.findOne({ where: { id: paperId, exam_id: exam.id } });
    if (!paper) throw new ApiError(404, 'Paper not found in this exam');
    if (found.some((e) => e.class_group_id !== paper.class_group_id)) throw new ApiError(422, 'That paper is not of the chosen students\' class');
  }
  await ExamFine.bulkCreate(ids.map((id) => ({
    campus_id: campusId, exam_id: exam.id, exam_paper_id: paperId || null, enrollment_id: id, kind, amount: money(amount),
    note: note?.trim() || null, on_fee_card: Boolean(onFeeCard), status: 'unpaid', created_by: userId,
  })));
  return { added: ids.length };
};

// "Fine every absentee": every student marked ABSENT on an award list of the exam (or of the
// chosen papers) gets an 'absent' fine for that paper, once (a fine already given for that paper,
// even waived, is not given again). Students left out of the exam are skipped.
const fineAbsentees = async (campusId, examId, userId, { amount, paperIds, onFeeCard }) => {
  const exam = await findExam(campusId, examId);
  if (!(Number(amount) > 0)) throw new ApiError(422, 'Enter the fine amount');
  const papers = await ExamPaper.findAll({ where: { exam_id: exam.id, ...(paperIds?.length ? { id: paperIds } : {}) }, attributes: ['id', 'class_group_id'] });
  if (!papers.length) return { added: 0, skipped: 0 };
  const absent = await ExamMark.findAll({ where: { exam_paper_id: papers.map((p) => p.id), attendance: 'absent' }, attributes: ['exam_paper_id', 'enrollment_id'], raw: true });
  if (!absent.length) return { added: 0, skipped: 0 };
  const enrollments = keepIn(await Enrollment.findAll({
    where: { id: [...new Set(absent.map((a) => a.enrollment_id))], campus_id: campusId, session_id: exam.session_id, status: STUDIED_SESSION },
    attributes: ['id', 'class_group_id', 'section_id'],
  }), await exclusionsOf(exam.id));
  const live = new Set(enrollments.map((e) => e.id));
  const given = new Set((await ExamFine.findAll({
    where: { exam_id: exam.id, kind: 'absent', exam_paper_id: { [Op.ne]: null } }, attributes: ['exam_paper_id', 'enrollment_id'], raw: true,
  })).map((f) => `${f.exam_paper_id}-${f.enrollment_id}`));
  const fresh = absent.filter((a) => live.has(a.enrollment_id) && !given.has(`${a.exam_paper_id}-${a.enrollment_id}`));
  if (fresh.length) {
    await ExamFine.bulkCreate(fresh.map((a) => ({
      campus_id: campusId, exam_id: exam.id, exam_paper_id: a.exam_paper_id, enrollment_id: a.enrollment_id, kind: 'absent',
      amount: money(amount), on_fee_card: Boolean(onFeeCard), status: 'unpaid', created_by: userId,
    })));
  }
  return { added: fresh.length, skipped: absent.length - fresh.length };
};

const findFine = async (campusId, fineId) => {
  const f = await ExamFine.findOne({ where: { id: fineId, campus_id: campusId }, include: INCLUDE });
  if (!f) throw new ApiError(404, 'Fine not found');
  return f;
};

const oneDto = async (campusId, fineId) => {
  const f = await findFine(campusId, fineId);
  const exam = await findExam(campusId, f.exam_id);
  return fineDto(f, await rollsOf(exam, [f.enrollment_id]), await usersOf([f]));
};

// Into the campus cash (or a chosen account), in ONE transaction with the "paid" mark.
const collectFine = async (campusId, fineId, { accountId, date }, userId, actor = null) => {
  const f = await findFine(campusId, fineId);
  await sequelize.transaction(async (transaction) => {
    const locked = await ExamFine.findOne({ where: { id: f.id, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!locked || locked.status !== 'unpaid') throw new ApiError(409, 'This fine is not unpaid');
    const account = accountId ? { id: accountId } : await defaultAccount(campusId, 'cash', transaction);
    const s = f.enrollment?.student;
    const txnId = await addOtherIncome({
      campusId, accountId: account.id, date: date || localToday(), amount: money(locked.amount), category: 'Exam fine',
      description: `${KIND_LABEL[locked.kind]}${f.paper?.subject?.name ? ` (${f.paper.subject.name})` : ''} · ${s?.full_name ?? ''}${s?.gr_no ? ` GR ${s.gr_no}` : ''}${locked.note ? ` · ${locked.note}` : ''}`.slice(0, 250),
      referenceNo: `EXF-${locked.id}`, userId, actor, transaction,
    });
    await locked.update({ status: 'paid', paid_on: date || localToday(), txn_id: txnId, received_by: userId }, { transaction });
  });
  return oneDto(campusId, fineId);
};

const waiveFine = async (campusId, fineId, reason, userId) => {
  const f = await findFine(campusId, fineId);
  if (f.status !== 'unpaid') throw new ApiError(409, 'This fine is not unpaid');
  if (!String(reason ?? '').trim()) throw new ApiError(422, 'Write why the fine is waived');
  await f.update({ status: 'waived', waive_reason: String(reason).trim().slice(0, 255), waived_by: userId, waived_at: new Date() });
  return oneDto(campusId, fineId);
};

// Print the fine on the student's fee card, or not (feeCards.service reads it).
const setOnFeeCard = async (campusId, fineId, onFeeCard) => {
  const f = await findFine(campusId, fineId);
  await f.update({ on_fee_card: Boolean(onFeeCard) });
  return oneDto(campusId, fineId);
};

// Only an UNPAID fine (entered by mistake) is removed; paid and waived fines stay on record.
const removeFine = async (campusId, fineId) => {
  const f = await findFine(campusId, fineId);
  if (f.status !== 'unpaid') throw new ApiError(409, 'Only an unpaid fine can be removed (paid and waived fines stay on record)');
  await f.destroy();
  return { removed: 1 };
};

// The student's own exam fines (My exams).
const finesOfEnrollment = async (enrollmentId) => {
  const rows = await ExamFine.findAll({ where: { enrollment_id: enrollmentId }, include: INCLUDE, order: [['createdAt', 'DESC']] });
  return rows.map((f) => ({ ...fineDto(f), examId: f.exam_id }));
};

module.exports = { KIND_LABEL, listFines, addFines, fineAbsentees, collectFine, waiveFine, setOnFeeCard, removeFine, finesOfEnrollment };
