const { Op } = require('sequelize');
const { sequelize, Subject, SubjectLevelPaper } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// What a subject is used for (step 33):
//   both       timetable and exams (Mathematics…)
//   timetable  taught only, never an exam paper (Drill, A.B.L…)
//   exam       an exam paper only, never in the timetable (English Grammar, General Viva…).
//              Made on Examination → Subject papers (step 39: the papers of a timetable subject
//              per class level, parent_subject_id = that subject); not shown on the Subjects page.
const USED_FOR = ['both', 'timetable', 'exam'];
const USABLE = { timetable: ['both', 'timetable'], exam: ['both', 'exam'] };

const includes = [
  { model: Subject, as: 'parent', attributes: ['id', 'name'] },
  { model: Subject, as: 'parts', attributes: ['id', 'name'] },
];

// rows of `table` using the subject (any of `columns`)
const count = async (table, columns, id, transaction) => {
  const where = columns.map((c) => `${c} = :id`).join(' OR ');
  const [[row]] = await sequelize.query(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, { replacements: { id }, transaction });
  return Number(row.n);
};
const slotsOf = (id, transaction) => count('timetable_slots', ['subject_id_1', 'subject_id_2'], id, transaction);
// exams not yet published whose date sheet has this subject: their names
const openExamsWith = async (id, transaction) => {
  const [rows] = await sequelize.query(`
    SELECT DISTINCT e.name FROM exam_papers p JOIN exams e ON e.id = p.exam_id
    WHERE p.subject_id = ? AND e.status <> 'published' ORDER BY e.name`, { replacements: [id], transaction });
  return rows.map((r) => r.name);
};

const sameName = (name, transaction) => Subject.findOne({
  where: sequelize.where(sequelize.fn('LOWER', sequelize.col('name')), String(name).toLowerCase()),
  transaction,
});

// ── List ───────────────────────────────────────────────────────────────────────

// usedFor = exactly that kind (Subjects page filter); usableFor = what may be picked for the
// timetable ('both' + 'timetable') or for exams ('both' + 'exam').
const listSubjects = async ({ search, category, usedFor, usableFor, page = 1, limit = 20 }) => {
  const where = {};
  if (search) where.name = { [Op.like]: `%${search}%` };
  if (category) where.category = category;
  if (usedFor) where.used_for = usedFor;
  else if (usableFor) where.used_for = USABLE[usableFor];

  const offset = (page - 1) * limit;
  const { count: total, rows } = await Subject.findAndCountAll({
    where, include: includes, distinct: true,
    order: [['name', 'ASC'], [{ model: Subject, as: 'parts' }, 'name', 'ASC']],
    limit, offset,
  });
  return { data: rows, total, page, limit };
};

// ── Get one ────────────────────────────────────────────────────────────────────

const getSubjectById = async (subjectId, options = {}) => {
  const subject = await Subject.findByPk(subjectId, { include: includes, ...options });
  if (!subject) throw new ApiError(404, 'Subject not found');
  return subject;
};

// ── Rules for used_for / parent ────────────────────────────────────────────────

// Can `subject` become `usedFor`? (throws 409 with the reason)
const checkUsedFor = async (subject, usedFor, transaction) => {
  if (!subject || subject.used_for === usedFor) return;
  if (usedFor === 'exam') {
    const slots = await slotsOf(subject.id, transaction);
    if (slots) throw new ApiError(409, `${subject.name} is in ${slots} timetable slot(s): take it out of the timetable first, or keep it for the timetable`);
    const parts = await Subject.count({ where: { parent_subject_id: subject.id }, transaction });
    if (parts) throw new ApiError(409, `${subject.name} has papers split from it: it must stay a timetable subject`);
  }
  if (usedFor === 'timetable') {
    const exams = await openExamsWith(subject.id, transaction);
    if (exams.length) throw new ApiError(409, `${subject.name} is on the date sheet of ${exams.join(', ')}: remove it there first, or keep it for exams`);
    const lists = await SubjectLevelPaper.count({ where: { subject_id: subject.id }, transaction });
    if (lists) throw new ApiError(409, `${subject.name} has exam papers set on Examination → Subject papers: set it back to one paper there first, or keep it for exams`);
  }
};

const cleanInitials = (v) => (v === undefined ? undefined : (String(v ?? '').trim() || null));

const checkUnique = async ({ name, name_initials }, exceptId, transaction) => {
  if (name !== undefined) {
    const dup = await sameName(name, transaction);
    if (dup && dup.id !== exceptId) throw new ApiError(409, 'A subject with this name already exists');
  }
  if (name_initials) {
    const dup = await Subject.findOne({ where: { name_initials }, transaction });
    if (dup && dup.id !== exceptId) throw new ApiError(409, 'A subject with these initials already exists');
  }
};

// ── Create ─────────────────────────────────────────────────────────────────────

// The Subjects page makes TIMETABLE subjects only ('both' = taught and examined, 'timetable' =
// taught only). An exam-only paper (General Viva, English Grammar…) is made on the Examination
// pages (date sheet, Subject papers), so it never reaches the timetable.
const TIMETABLE_KINDS = ['both', 'timetable'];
const EXAM_SIDE = 'Exam-only papers are added on Examination → Date sheet or Subject papers';

const createSubject = async ({ name, name_initials, category, used_for = 'both' }) => {
  if (!TIMETABLE_KINDS.includes(used_for)) throw new ApiError(422, EXAM_SIDE);
  const initials = cleanInitials(name_initials);
  await checkUnique({ name, name_initials: initials });
  const subject = await Subject.create({ name, name_initials: initials, category, used_for });
  return getSubjectById(subject.id);
};

// ── Update ─────────────────────────────────────────────────────────────────────

const updateSubject = async (subjectId, { name, name_initials, category, used_for }) => {
  const subject = await getSubjectById(subjectId);
  // an exam-only paper stays on the exam side; a timetable subject never becomes one
  if (subject.used_for === 'exam') throw new ApiError(409, `${subject.name} is an exam-only paper. ${EXAM_SIDE}.`);
  if (used_for !== undefined && !TIMETABLE_KINDS.includes(used_for)) throw new ApiError(422, EXAM_SIDE);
  const initials = cleanInitials(name_initials);
  await checkUnique({ name, name_initials: initials }, subject.id);

  const usedFor = used_for ?? subject.used_for;
  await checkUsedFor(subject, usedFor);
  await subject.update({
    ...(name !== undefined && { name }),
    ...(initials !== undefined && { name_initials: initials }),
    ...(category !== undefined && { category }),
    used_for: usedFor,
    // only an "Exams only" paper belongs to a subject (Subject papers)
    ...(usedFor !== 'exam' && { parent_subject_id: null }),
  });
  return getSubjectById(subject.id);
};

// ── Delete ─────────────────────────────────────────────────────────────────────

// Only a subject used nowhere (a wrong entry): otherwise 409 with where it is used.
const USES = [
  ['timetable slot(s)', 'timetable_slots', ['subject_id_1', 'subject_id_2']],
  ['exam paper(s)', 'exam_papers'],
  ['entry test paper(s)', 'entry_test_papers'],
  ['assignment(s)', 'homeworks'],
  ['course file(s)', 'course_materials'],
  ['book chapter(s)', 'course_chapters'],
  ['question(s)', 'question_bank'],
  ['lecture record(s)', 'lecture_logs'],
  ['syllabus plan(s)', 'syllabus_plans'],
  ['subject paper list(s) (Examination → Subject papers)', 'subject_level_papers', ['subject_id', 'paper_subject_id']],
];

const deleteSubject = async (subjectId) => {
  const subject = await getSubjectById(subjectId);
  const used = [];
  for (const [label, table, columns = ['subject_id']] of USES) {
    const n = await count(table, columns, subject.id);
    if (n) used.push(`${n} ${label}`);
  }
  if (used.length) throw new ApiError(409, `${subject.name} is used (${used.join(', ')}): it cannot be deleted`);
  // its split papers stay, no longer linked (the exam office enters their marks)
  await subject.destroy();
};

module.exports = { USED_FOR, listSubjects, getSubjectById, createSubject, updateSubject, deleteSubject, sameName, cleanInitials };
