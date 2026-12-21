const { Op } = require('sequelize');
const {
  sequelize, Subject, SubjectLevelPaper, ExamPaperTeacher, ClassGroup, Section, Staff, StaffPosting, AcademicSession, Exam, ExamPaper,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { isExamSubject, subjectTeachers, levelPaperMap } = require('../utils/examRules');
const { sameName } = require('../../subjects/services/subjects.service');

// Examination → Subject papers (step 39).
// 1. The exam papers of a timetable subject in a class LEVEL, school-wide: English in 3rd = English
//    Textbook, English Grammar, English Oral (`subject_level_papers`). Each paper is a subject row:
//    the subject itself or an "Exams only" subject linked to it (parent_subject_id). No rows = one
//    paper, the subject itself. The date sheet offers each class exactly these papers.
// 2. Who enters a paper's marks in each section of the campus (`exam_paper_teachers`): the
//    subject's timetable teacher (no row, default), the exam office (staff_id NULL) or a named
//    teacher. `subjectTeachers` (examRules) applies it to award lists, paper uploads, results,
//    course articulation / question bank and paper makers.

const MAX_PAPERS = 8;
const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const lower = (v) => cleanName(v).toLowerCase();

const sessionOf = async (sessionId) => {
  const session = sessionId
    ? await AcademicSession.findByPk(sessionId)
    : await AcademicSession.findOne({ where: { status: 'active' } });
  if (!session) throw new ApiError(404, 'Academic session not found');
  return session;
};

// ── Overview: everything the page needs for one campus + session ─────────────

const overview = async (campusId, sessionId) => {
  const session = await sessionOf(sessionId);
  const [classes, timetable, subjects, lists, postings] = await Promise.all([
    ClassGroup.findAll({
      where: { campus_id: campusId, session_id: session.id },
      attributes: ['id', 'name', 'level'],
      include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }],
      order: [['level', 'ASC'], ['name', 'ASC'], [{ model: Section, as: 'sections' }, 'name', 'ASC']],
    }),
    subjectTeachers(campusId, session.id, { withParts: false }),
    Subject.findAll({
      attributes: ['id', 'name', 'used_for', 'parent_subject_id'],
      include: [{ model: Subject, as: 'parent', attributes: ['id', 'name'] }],
      order: [['name', 'ASC']],
    }),
    levelPaperMap(),
    StaffPosting.findAll({
      where: { campus_id: campusId, is_active: true },
      attributes: ['staff_id'],
      include: [{ model: Staff, as: 'staff', required: true, attributes: ['id', 'full_name', 'gender'] }],
    }),
  ]);
  const byId = new Map(subjects.map((s) => [s.id, s]));
  const examOk = (id) => byId.has(id) && isExamSubject(byId.get(id));
  const sectionIds = classes.flatMap((c) => c.sections.map((s) => s.id));
  const levelOfClass = new Map(classes.map((c) => [c.id, c.level]));

  // papers on this session's date sheets that belong to no timetable subject (General Viva…):
  // they can get a teacher too
  const examIds = (await Exam.findAll({ where: { campus_id: campusId, session_id: session.id }, attributes: ['id'], raw: true })).map((e) => e.id);
  const sheetPapers = examIds.length ? await ExamPaper.findAll({
    where: { exam_id: examIds }, attributes: ['class_group_id', 'subject_id'], group: ['class_group_id', 'subject_id'], raw: true,
  }) : [];

  const levels = new Map();
  for (const c of classes) {
    if (c.level == null) continue;
    if (!levels.has(c.level)) levels.set(c.level, { level: c.level, classes: [], subjects: new Map(), others: new Map() });
    levels.get(c.level).classes.push({ id: c.id, name: c.name, sections: c.sections.map((s) => ({ id: s.id, name: s.name })) });
  }
  const addSubject = (lv, id, taught) => {
    const row = lv.subjects.get(id);
    if (row) { row.taught = row.taught || taught; return; }
    const papers = (lists.get(`${id}-${lv.level}`) ?? [{ id }]).map((p) => ({ id: p.id, name: byId.get(p.id)?.name ?? p.name, self: p.id === id }));
    lv.subjects.set(id, { id, name: byId.get(id).name, taught, papers, own: lists.has(`${id}-${lv.level}`) });
  };
  const timetableTeachers = {};
  for (const [key, staff] of timetable) {
    const [cg, sec, subj] = key.split('-').map(Number);
    timetableTeachers[`${sec}-${subj}`] = staff;
    const lv = levels.get(levelOfClass.get(cg));
    if (lv && examOk(subj) && byId.get(subj).used_for === 'both') addSubject(lv, subj, true);
  }
  for (const key of lists.keys()) {
    const [subj, level] = key.split('-').map(Number);
    const lv = levels.get(level);
    if (lv && byId.has(subj) && byId.get(subj).used_for === 'both') addSubject(lv, subj, false);
  }
  for (const p of sheetPapers) {
    const lv = levels.get(levelOfClass.get(p.class_group_id));
    const s = byId.get(p.subject_id);
    if (lv && s && s.used_for === 'exam' && !s.parent_subject_id && isExamSubject(s)) lv.others.set(s.id, { id: s.id, name: s.name });
  }

  const appointed = sectionIds.length ? await ExamPaperTeacher.findAll({
    where: { campus_id: campusId, section_id: sectionIds }, attributes: ['section_id', 'subject_id', 'staff_id'], raw: true,
  }) : [];
  const staff = [...new Map(postings.map((p) => [p.staff.id, { id: p.staff.id, name: p.staff.full_name }])).values()]
    .sort((a, b) => a.name.replace(/^(Mr\.|Miss)\s+/i, '').localeCompare(b.name.replace(/^(Mr\.|Miss)\s+/i, '')));

  return {
    sessionId: session.id,
    levels: [...levels.values()].map((lv) => ({
      level: lv.level,
      classes: lv.classes,
      subjects: [...lv.subjects.values()].sort((a, b) => a.name.localeCompare(b.name)),
      others: [...lv.others.values()].sort((a, b) => a.name.localeCompare(b.name)),
    })),
    // every subject that is taught and examined (the "Another subject" picker)
    subjects: subjects.filter((s) => s.used_for === 'both' && isExamSubject(s)).map((s) => ({ id: s.id, name: s.name })),
    // exam-only papers: names to reuse while typing (with the subject they belong to)
    examPapers: subjects.filter((s) => s.used_for === 'exam').map((s) => ({ id: s.id, name: s.name, of: s.parent?.name ?? null, ofId: s.parent_subject_id })),
    timetableTeachers,
    appointed: appointed.map((a) => ({ sectionId: a.section_id, subjectId: a.subject_id, staffId: a.staff_id })),
    staff,
  };
};

// ── The papers of a subject in a class level (school-wide) ───────────────────

const savePapers = async (subjectId, level, names, userId) => sequelize.transaction(async (transaction) => {
  const subject = await Subject.findByPk(subjectId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!subject) throw new ApiError(404, 'Subject not found');
  if (subject.used_for !== 'both' || !isExamSubject(subject)) {
    throw new ApiError(422, `${subject.name} is not set for "Timetable and exams" on the Subjects page: it has no exam papers`);
  }
  const clean = names.map(cleanName);
  if (!clean.length || clean.length > MAX_PAPERS) throw new ApiError(422, `A subject has 1 to ${MAX_PAPERS} papers`);
  if (clean.some((n) => n.length < 2)) throw new ApiError(422, 'Type the name of each paper');
  const seen = new Set();
  for (const n of clean) {
    if (seen.has(n.toLowerCase())) throw new ApiError(422, `${n} is typed twice`);
    seen.add(n.toLowerCase());
  }

  const ids = [];
  for (const name of clean) {
    if (name.toLowerCase() === lower(subject.name)) { ids.push(subject.id); continue; }
    const found = await sameName(name, transaction);
    if (found) {
      if (found.used_for !== 'exam') throw new ApiError(409, `${found.name} is a timetable subject: give this paper another name`);
      if (found.parent_subject_id && found.parent_subject_id !== subject.id) {
        const other = await Subject.findByPk(found.parent_subject_id, { attributes: ['name'], transaction });
        throw new ApiError(409, `${found.name} is already a paper of ${other?.name ?? 'another subject'}: give this paper another name`);
      }
      if (!found.parent_subject_id) await found.update({ parent_subject_id: subject.id }, { transaction });
      ids.push(found.id);
    } else {
      const created = await Subject.create({
        name, name_initials: null, category: subject.category, used_for: 'exam', parent_subject_id: subject.id,
      }, { transaction });
      ids.push(created.id);
    }
  }

  await SubjectLevelPaper.destroy({ where: { subject_id: subject.id, level }, transaction });
  // one paper with the subject's own name = the default: nothing stored
  if (!(ids.length === 1 && ids[0] === subject.id)) {
    await SubjectLevelPaper.bulkCreate(ids.map((id, i) => ({
      subject_id: subject.id, level, paper_subject_id: id, sort_order: i, updated_by: userId ?? null,
    })), { transaction });
  }
  const rows = await Subject.findAll({ where: { id: ids }, attributes: ['id', 'name'], transaction });
  const nameOf = new Map(rows.map((r) => [r.id, r.name]));
  return { subjectId: subject.id, level, papers: ids.map((id) => ({ id, name: nameOf.get(id), self: id === subject.id })) };
});

// ── Who enters the marks, per section of the campus ──────────────────────────

// items [{ sectionId, subjectId, mode: 'teacher' | 'office' | 'staff', staffId }]:
// teacher = the subject's timetable teacher (row removed), office = the exam office, staff = named.
const saveAppointments = async (campusId, sessionId, items, userId) => {
  const session = await sessionOf(sessionId);
  const sectionIds = [...new Set(items.map((i) => i.sectionId))];
  const sections = await Section.findAll({
    where: { id: sectionIds }, attributes: ['id'],
    include: [{ model: ClassGroup, as: 'classGroup', required: true, attributes: [], where: { campus_id: campusId, session_id: session.id } }],
    raw: true,
  });
  if (sections.length !== sectionIds.length) throw new ApiError(422, 'A section is not at this campus in this session');
  const subjectIds = [...new Set(items.map((i) => i.subjectId))];
  const subjects = await Subject.findAll({ where: { id: subjectIds }, attributes: ['id', 'name', 'used_for'] });
  if (subjects.length !== subjectIds.length) throw new ApiError(422, 'Unknown paper');
  const notExam = subjects.find((s) => !isExamSubject(s));
  if (notExam) throw new ApiError(422, `${notExam.name} is not an exam paper`);
  const staffIds = [...new Set(items.filter((i) => i.mode === 'staff').map((i) => i.staffId))];
  if (items.some((i) => i.mode === 'staff' && !i.staffId)) throw new ApiError(422, 'Choose the teacher');
  if (staffIds.length) {
    const posted = new Set((await StaffPosting.findAll({
      where: { campus_id: campusId, staff_id: staffIds, is_active: true }, attributes: ['staff_id'], raw: true,
    })).map((p) => p.staff_id));
    if (staffIds.some((id) => !posted.has(id))) throw new ApiError(422, 'A teacher chosen is not working at this campus');
  }

  await sequelize.transaction(async (transaction) => {
    for (const it of items) {
      const where = { section_id: it.sectionId, subject_id: it.subjectId };
      if (it.mode === 'teacher') { await ExamPaperTeacher.destroy({ where, transaction }); continue; }
      const staffId = it.mode === 'office' ? null : it.staffId;
      const row = await ExamPaperTeacher.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
      if (row) await row.update({ staff_id: staffId, set_by: userId ?? null }, { transaction });
      else await ExamPaperTeacher.create({ campus_id: campusId, ...where, staff_id: staffId, set_by: userId ?? null }, { transaction });
    }
  });
  const appointed = await ExamPaperTeacher.findAll({
    where: { campus_id: campusId, section_id: { [Op.in]: sectionIds } }, attributes: ['section_id', 'subject_id', 'staff_id'], raw: true,
  });
  return { appointed: appointed.map((a) => ({ sectionId: a.section_id, subjectId: a.subject_id, staffId: a.staff_id })) };
};

module.exports = { overview, savePapers, saveAppointments, MAX_PAPERS };
