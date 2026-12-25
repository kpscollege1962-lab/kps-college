const {
  sequelize, Subject, ExamPaperTeacher, ClassGroup, Section, StaffPosting,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { isExamSubject } = require('../utils/examRules');
const { sameName } = require('../../subjects/services/subjects.service');

// Exam papers and who enters their marks, done on the DATE SHEET (the Subject papers page was
// removed, Dec 2026).
// - A new exam-only subject (General Viva, English Grammar…) is typed on the date sheet
//   (`addExamSubject`). With "Paper of" a taught subject it is that subject's paper
//   (parent_subject_id): the subject's timetable teacher of each section enters its marks by
//   itself (`subjectTeachers` withParts). Never shown in the timetable.
// - Who enters a paper's marks in a section (`exam_paper_teachers`): the timetable teacher (no row,
//   default), the exam office (staff_id NULL) or a named teacher of the campus. Saved with the date
//   sheet (`checkAppointments` / `writeAppointments`); `subjectTeachers` (examRules) applies it to
//   award lists, paper uploads, results, course articulation / question bank and paper makers.
// - subject_level_papers (papers of a subject per class level, step 39) are still read
//   (`levelPaperMap`): the date sheet offers those papers as the class's chips.

const cleanName = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

// items [{ sectionId, subjectId, mode: 'teacher' | 'office' | 'staff', staffId }]:
// teacher = the subject's timetable teacher (row removed), office = the exam office, staff = named.
// Checks the sections (this campus + session), the papers (exam subjects) and the teachers
// (posted at the campus). Also used by the date sheet (saveClassPapers).
const checkAppointments = async (campusId, sessionId, items, transaction = null) => {
  if (!items.length) return;
  const sectionIds = [...new Set(items.map((i) => i.sectionId))];
  const sections = await Section.findAll({
    where: { id: sectionIds }, attributes: ['id'],
    include: [{ model: ClassGroup, as: 'classGroup', required: true, attributes: [], where: { campus_id: campusId, session_id: sessionId } }],
    raw: true, transaction,
  });
  if (sections.length !== sectionIds.length) throw new ApiError(422, 'A section is not at this campus in this session');
  const subjectIds = [...new Set(items.map((i) => i.subjectId))];
  const subjects = await Subject.findAll({ where: { id: subjectIds }, attributes: ['id', 'name', 'used_for'], transaction });
  if (subjects.length !== subjectIds.length) throw new ApiError(422, 'Unknown paper');
  const notExam = subjects.find((s) => !isExamSubject(s));
  if (notExam) throw new ApiError(422, `${notExam.name} is not an exam paper`);
  if (items.some((i) => i.mode === 'staff' && !i.staffId)) throw new ApiError(422, 'Choose the teacher');
  const staffIds = [...new Set(items.filter((i) => i.mode === 'staff').map((i) => i.staffId))];
  if (staffIds.length) {
    const posted = new Set((await StaffPosting.findAll({
      where: { campus_id: campusId, staff_id: staffIds, is_active: true, is_timetable_eligible: true }, attributes: ['staff_id'], raw: true, transaction,
    })).map((p) => p.staff_id));
    if (staffIds.some((id) => !posted.has(id))) throw new ApiError(422, 'A person chosen is not a teacher at this campus (staff profile → Employment → Available for Timetable)');
  }
};

const writeAppointments = async (campusId, items, userId, transaction) => {
  for (const it of items) {
    const where = { section_id: it.sectionId, subject_id: it.subjectId };
    if (it.mode === 'teacher') { await ExamPaperTeacher.destroy({ where, transaction }); continue; }
    const staffId = it.mode === 'office' ? null : it.staffId;
    const row = await ExamPaperTeacher.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
    if (row) await row.update({ staff_id: staffId, set_by: userId ?? null }, { transaction });
    else await ExamPaperTeacher.create({ campus_id: campusId, ...where, staff_id: staffId, set_by: userId ?? null }, { transaction });
  }
};

// ── A new exam-only subject, typed on the date sheet ─────────────────────────

// Kept on the EXAM side only (used_for 'exam'), so it never shows in the timetable, the Subjects
// page, homework, lecture or class tests. `parentId` = "Paper of" a taught subject (timetable +
// exams, not itself a paper): its timetable teacher enters the marks. A name already in use is
// reused when it may be an exam paper (a different "Paper of" = 409); a timetable-only subject
// (Drill…) = 409.
// "Paper of": a taught subject (timetable + exams, not itself a paper), or null.
const parentFor = async (parentId, name, transaction) => {
  if (!parentId) return null;
  const parent = await Subject.findByPk(parentId, { attributes: ['id', 'name', 'category', 'used_for', 'parent_subject_id'], transaction });
  if (!parent) throw new ApiError(404, 'Subject not found');
  if (parent.used_for !== 'both' || parent.parent_subject_id || !isExamSubject(parent)) {
    throw new ApiError(422, `${parent.name} is not a taught exam subject: a paper can only belong to a subject of the timetable`);
  }
  if (parent.name.toLowerCase() === name.toLowerCase()) throw new ApiError(422, `Give the paper of ${parent.name} its own name (English Grammar, English Oral…)`);
  return parent;
};

const checkName = (rawName) => {
  const name = cleanName(rawName);
  if (name.length < 2 || name.length > 100) throw new ApiError(422, 'Type the subject name (2 to 100 letters)');
  if (!isExamSubject(name)) throw new ApiError(422, `${name} is never an exam subject`);
  return name;
};

const examSubjectDto = async (subject, parent, transaction) => {
  const of = subject.parent_subject_id
    ? (parent?.id === subject.parent_subject_id ? parent : await Subject.findByPk(subject.parent_subject_id, { attributes: ['id', 'name'], transaction }))
    : null;
  return {
    id: subject.id, name: subject.name, usedFor: subject.used_for, examOnly: subject.used_for === 'exam',
    splitFrom: of?.name ?? null, parent: of ? { id: of.id, name: of.name } : null,
  };
};

const addExamSubject = async (rawName, parentId = null) => {
  const name = checkName(rawName);
  return sequelize.transaction(async (transaction) => {
    const parent = await parentFor(parentId, name, transaction);
    const found = await sameName(name, transaction);
    let subject = found;
    if (found) {
      if (!isExamSubject(found)) throw new ApiError(409, `${found.name} is a timetable-only subject: give the exam subject another name`);
      if (parent) {
        if (found.used_for !== 'exam') throw new ApiError(409, `${found.name} is a timetable subject: give the paper of ${parent.name} another name`);
        if (found.parent_subject_id && found.parent_subject_id !== parent.id) {
          const other = await Subject.findByPk(found.parent_subject_id, { attributes: ['name'], transaction });
          throw new ApiError(409, `${found.name} is already a paper of ${other?.name ?? 'another subject'}: give it another name`);
        }
        if (!found.parent_subject_id) await found.update({ parent_subject_id: parent.id }, { transaction });
      }
    } else {
      subject = await Subject.create({
        name, name_initials: null, category: parent?.category ?? 'general',
        used_for: 'exam', parent_subject_id: parent?.id ?? null,
      }, { transaction });
    }
    return { created: !found, subject: await examSubjectDto(subject, parent, transaction) };
  });
};

// ── Edit an exam-only subject (Subjects page → "Exam only" → Edit) ──────────
// name (renames it everywhere: date sheets, award lists, results / DMCs, old ones too) and
// "Paper of" (parentId: a taught subject whose timetable teacher of each section then enters the
// marks; null = none, the date sheet names who does). A teacher named on the date sheet for a
// section ("Who enters the marks") still comes first. Only exam-only subjects (used_for 'exam').
const updateExamSubject = async (subjectId, { name: rawName, parentId }) => sequelize.transaction(async (transaction) => {
  const subject = await Subject.findByPk(subjectId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!subject) throw new ApiError(404, 'Subject not found');
  if (subject.used_for !== 'exam') throw new ApiError(409, `${subject.name} is a timetable subject: edit it with the timetable subjects`);
  const name = rawName === undefined ? subject.name : checkName(rawName);
  const dup = await sameName(name, transaction);
  if (dup && dup.id !== subject.id) throw new ApiError(409, `A subject named ${dup.name} already exists`);
  const nextParent = parentId === undefined ? subject.parent_subject_id : parentId;
  const parent = await parentFor(nextParent, name, transaction);
  await subject.update({ name, parent_subject_id: parent?.id ?? null }, { transaction });
  return examSubjectDto(subject, parent, transaction);
});

module.exports = { checkAppointments, writeAppointments, addExamSubject, updateExamSubject };
