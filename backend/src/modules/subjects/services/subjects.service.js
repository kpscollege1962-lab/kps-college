const { Op } = require('sequelize');
const { sequelize, Subject } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// What a subject is used for (step 33):
//   both       timetable and exams (Mathematics…)
//   timetable  taught only, never an exam paper (Drill, A.B.L…)
//   exam       an exam paper only, never in the timetable (English Grammar, General Viva…).
//              Split from a subject (parent_subject_id): the parent's teacher of each class +
//              section enters its marks. Not split: the exam office does.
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

// The parent a split paper may have: a subject that is taught (not "Exams only") and is not
// itself split from another one.
const checkParent = async (subject, parentId, transaction) => {
  if (parentId == null) return null;
  if (subject && Number(parentId) === subject.id) throw new ApiError(422, 'A subject cannot be split from itself');
  const parent = await Subject.findByPk(parentId, { transaction });
  if (!parent) throw new ApiError(422, 'The subject it is split from was not found');
  if (parent.used_for === 'exam') throw new ApiError(422, `${parent.name} is an exam paper only: split from a subject that is taught in the timetable`);
  return parent;
};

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

const createSubject = async ({ name, name_initials, category, used_for = 'both', parent_subject_id = null }) => {
  const initials = cleanInitials(name_initials);
  await checkUnique({ name, name_initials: initials });
  const parentId = used_for === 'exam' ? parent_subject_id ?? null : null;
  await checkParent(null, parentId);
  const subject = await Subject.create({ name, name_initials: initials, category, used_for, parent_subject_id: parentId });
  return getSubjectById(subject.id);
};

// ── Update ─────────────────────────────────────────────────────────────────────

const updateSubject = async (subjectId, { name, name_initials, category, used_for, parent_subject_id }) => {
  const subject = await getSubjectById(subjectId);
  const initials = cleanInitials(name_initials);
  await checkUnique({ name, name_initials: initials }, subject.id);

  const usedFor = used_for ?? subject.used_for;
  await checkUsedFor(subject, usedFor);
  // only an "Exams only" paper can be split from a subject
  let parentId = parent_subject_id !== undefined ? parent_subject_id : subject.parent_subject_id;
  if (usedFor !== 'exam') parentId = null;
  if (parentId != null && parentId !== subject.parent_subject_id) await checkParent(subject, parentId);

  await subject.update({
    ...(name !== undefined && { name }),
    ...(initials !== undefined && { name_initials: initials }),
    ...(category !== undefined && { category }),
    used_for: usedFor,
    parent_subject_id: parentId ?? null,
  });
  return getSubjectById(subject.id);
};

// ── Split for exams ────────────────────────────────────────────────────────────

// English Textbook -> English Grammar + English Oral: each part is an "Exams only" paper linked
// to the subject (the same teacher enters its marks). A part typed with the name of an existing
// subject is linked when that subject is not taught in the timetable. `keepParent` false = the
// subject itself is no longer an exam paper ("Timetable only").
const splitSubject = async (subjectId, { parts, keepParent = true }) => {
  return sequelize.transaction(async (transaction) => {
    const parent = await getSubjectById(subjectId, { transaction });
    if (parent.used_for === 'exam') throw new ApiError(422, `${parent.name} is an exam paper only: only a timetable subject can be split`);
    const names = new Set();
    for (const p of parts) {
      const name = String(p.name ?? '').replace(/\s+/g, ' ').trim();
      if (name.length < 2) throw new ApiError(422, 'Type the name of each part');
      if (name.toLowerCase() === parent.name.toLowerCase()) throw new ApiError(422, `A part cannot be called ${parent.name}`);
      if (names.has(name.toLowerCase())) throw new ApiError(422, `${name} is typed twice`);
      names.add(name.toLowerCase());
      const found = await sameName(name, transaction);
      if (found) {
        if (found.parent_subject_id && found.parent_subject_id !== parent.id) {
          const other = await Subject.findByPk(found.parent_subject_id, { transaction });
          throw new ApiError(409, `${found.name} is already split from ${other?.name ?? 'another subject'}`);
        }
        const slots = await slotsOf(found.id, transaction);
        if (slots) throw new ApiError(409, `${found.name} is taught in the timetable (${slots} slot(s)): it cannot be a part of ${parent.name}`);
        const own = await Subject.count({ where: { parent_subject_id: found.id }, transaction });
        if (own) throw new ApiError(409, `${found.name} has its own split papers`);
        await found.update({ used_for: 'exam', parent_subject_id: parent.id }, { transaction });
      } else {
        const initials = cleanInitials(p.name_initials);
        if (initials && await Subject.findOne({ where: { name_initials: initials }, transaction })) {
          throw new ApiError(409, `The initials ${initials} are already used`);
        }
        await Subject.create({ name, name_initials: initials, category: parent.category, used_for: 'exam', parent_subject_id: parent.id }, { transaction });
      }
    }
    const usedFor = keepParent ? 'both' : 'timetable';
    if (parent.used_for !== usedFor) {
      await checkUsedFor(parent, usedFor, transaction);
      await parent.update({ used_for: usedFor }, { transaction });
    }
    return getSubjectById(parent.id, { transaction });
  });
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

module.exports = { USED_FOR, listSubjects, getSubjectById, createSubject, updateSubject, splitSubject, deleteSubject };
