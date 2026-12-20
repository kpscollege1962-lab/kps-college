const { Op } = require('sequelize');
const { TimetableSlot, ClassGroup, Subject, Staff, Exam } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { subjectsForTeacher } = require('../../teacher/utils/slotSubjects');

// The usual Pakistani board grading (percentage), highest first. Editable per exam.
const DEFAULT_GRADE_SCALE = [
  { grade: 'A1', min: 80, remark: 'Outstanding' },
  { grade: 'A', min: 70, remark: 'Excellent' },
  { grade: 'B', min: 60, remark: 'Very good' },
  { grade: 'C', min: 50, remark: 'Good' },
  { grade: 'D', min: 40, remark: 'Fair' },
  { grade: 'E', min: 33, remark: 'Satisfactory' },
  { grade: 'F', min: 0, remark: 'Fail' },
];

const KINDS = { test: 'Test', mid_term: 'Mid term', final: 'Final term', other: 'Other' };
const STATUSES = ['draft', 'scheduled', 'marking', 'published'];

// Timetable "subjects" that are never examined.
const NON_EXAM_SUBJECT = /^\s*(drill|break|recess|assembly|lunch)\s*$/i;
// A subject (or its name) that may be an exam paper: never Drill / Break…, never one set to
// "Timetable only" on the Subjects page (step 33).
const isExamSubject = (subject) => {
  const name = typeof subject === 'string' ? subject : subject?.name;
  if (NON_EXAM_SUBJECT.test(String(name ?? ''))) return false;
  return typeof subject === 'string' || subject?.used_for !== 'timetable';
};

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const round2 = (n) => Math.round(n * 100) / 100;

const scaleOf = (exam) => {
  const s = Array.isArray(exam.grade_scale) && exam.grade_scale.length ? exam.grade_scale : DEFAULT_GRADE_SCALE;
  return [...s].sort((a, b) => b.min - a.min);
};

const gradeFor = (percent, scale) => {
  if (percent === null || percent === undefined) return null;
  return scale.find((g) => percent >= Number(g.min)) ?? scale[scale.length - 1];
};

// Pass marks of a paper: its own, else the exam's pass percentage of its total (rounded up).
const passMarksOf = (paper, exam) => {
  const own = num(paper.pass_marks);
  if (own !== null) return own;
  // whole marks, rounded up: 33% of 50 = 16.5 -> 17
  return Math.ceil(round2((num(paper.total_marks) * num(exam.pass_percent)) / 100));
};

// The two parts of a paper's total (step 32): Objective / Oral and Subjective. obj_marks NULL / 0 =
// the whole paper is subjective (papers made before). `split` = both parts > 0 (two mark boxes).
const partsOf = (paper) => {
  const total = num(paper.total_marks ?? paper.totalMarks) ?? 0;
  const obj = Math.min(total, Math.max(0, num(paper.obj_marks ?? paper.objMarks) ?? 0));
  const subj = round2(total - obj);
  return { total, obj, subj, split: obj > 0 && subj > 0, only: obj > 0 && subj === 0 ? 'obj' : 'subj' };
};

// "Who teaches what" from the timetable for a campus + session:
//   Map `${classGroupId}-${sectionId}-${subjectId}` -> [{ id, name }] (staff)
// An exam paper split from a subject (English Grammar from English Textbook, step 33) gets the
// teachers of its parent in each class + section (`withParts`, default on; the Lecture module
// leaves it off: a split paper is never taught on its own).
const subjectTeachers = async (campusId, sessionId, { withParts = true } = {}) => {
  const slots = await TimetableSlot.findAll({
    include: [
      { model: ClassGroup, as: 'classGroup', required: true, attributes: ['id'], where: { campus_id: campusId, session_id: sessionId } },
      { model: Subject, as: 'subject1', attributes: ['id', 'name'] },
      { model: Subject, as: 'subject2', attributes: ['id', 'name'] },
      { model: Staff, as: 'staff1', attributes: ['id', 'full_name', 'gender'] },
      { model: Staff, as: 'staff2', attributes: ['id', 'full_name', 'gender'] },
    ],
  });
  const out = new Map();
  for (const slot of slots) {
    if (slot.section_id == null) continue;
    for (const staff of [slot.staff1, slot.staff2]) {
      if (!staff) continue;
      for (const subject of subjectsForTeacher(slot, staff.id)) {
        const key = `${slot.class_group_id}-${slot.section_id}-${subject.id}`;
        if (!out.has(key)) out.set(key, []);
        if (!out.get(key).some((s) => s.id === staff.id)) out.get(key).push({ id: staff.id, name: staff.full_name });
      }
    }
  }
  if (!withParts) return out;
  const parts = await Subject.findAll({ where: { used_for: 'exam', parent_subject_id: { [Op.ne]: null } }, attributes: ['id', 'parent_subject_id'], raw: true });
  if (!parts.length) return out;
  const partsOfParent = new Map();
  for (const p of parts) {
    if (!partsOfParent.has(p.parent_subject_id)) partsOfParent.set(p.parent_subject_id, []);
    partsOfParent.get(p.parent_subject_id).push(p.id);
  }
  for (const [key, staff] of [...out]) {
    const [cg, sec, subj] = key.split('-').map(Number);
    for (const partId of partsOfParent.get(subj) ?? []) {
      const partKey = `${cg}-${sec}-${partId}`;
      if (!out.has(partKey)) out.set(partKey, []);
      for (const s of staff) if (!out.get(partKey).some((x) => x.id === s.id)) out.get(partKey).push(s);
    }
  }
  return out;
};

// Does this staff member teach `subjectId` in class (+ section, or any section)?
const teaches = (teachersMap, staffId, classGroupId, subjectId, sectionId = null) => {
  if (!staffId) return false;
  for (const [key, staff] of teachersMap) {
    const [cg, sec, subj] = key.split('-').map(Number);
    if (cg !== classGroupId || subj !== subjectId) continue;
    if (sectionId !== null && sec !== sectionId) continue;
    if (staff.some((s) => s.id === staffId)) return true;
  }
  return false;
};

const findExam = async (campusId, examId, options = {}) => {
  const exam = await Exam.findOne({ where: { id: examId, campus_id: campusId }, ...options });
  if (!exam) throw new ApiError(404, 'Exam not found');
  return exam;
};

// Who is acting, from the request: the staff record (teachers) and what the ability allows.
const actorOf = async (req) => {
  const staff = await Staff.findOne({ where: { user_id: req.user.id }, attributes: ['id'] });
  return {
    userId: req.user.id,
    staffId: staff?.id ?? null,
    manageMarks: req.ability.can('manage', 'ExamMarks'),
    readMarks: req.ability.can('read', 'ExamMarks'),
    manageResults: req.ability.can('manage', 'ExamResults'),
    readResults: req.ability.can('read', 'ExamResults'),
    manageFiles: req.ability.can('manage', 'ExamPaperFile'),
    readFiles: req.ability.can('read', 'ExamPaperFile'),
    manageContent: req.ability.can('manage', 'ExamContent'),
    readContent: req.ability.can('read', 'ExamContent'),
    writeContent: req.ability.can('write', 'ExamContent'),
    // class tests / quizzes (step 38): manage = the exam office, read = viewers, schedule = teachers
    manageTests: req.ability.can('manage', 'ClassTest'),
    readTests: req.ability.can('read', 'ClassTest'),
  };
};

// When a paper is over (the server's local clock = the school's): its date + start time + its
// minutes. No start time = the end of the paper's day. No date = not held yet (null).
const paperEndsAt = (paper) => {
  const date = paper?.paper_date ? String(paper.paper_date).slice(0, 10) : null;
  if (!date) return null;
  const [y, m, d] = date.split('-').map(Number);
  if (!paper.start_time) return new Date(y, m - 1, d + 1, 0, 0, 0);
  const [hh, mm] = String(paper.start_time).split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm + (Number(paper.duration_minutes) || 0), 0);
};
const endText = (end, timed) => {
  const dayText = end.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (!timed) {
    const last = new Date(end.getTime() - 1);
    return `after ${last.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  return `${dayText} at ${end.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};
// Marks of a paper are entered only once the paper is over (everyone, the exam office too):
// null = open, else the reason.
const marksClosedReason = (paper, now = new Date()) => {
  const end = paperEndsAt(paper);
  if (!end) return 'This paper has no date on the date sheet yet: marks can be entered once the paper has been held.';
  if (now < end) return `Marks can be entered once the paper is over: ${endText(end, Boolean(paper.start_time))}.`;
  return null;
};

module.exports = {
  DEFAULT_GRADE_SCALE, KINDS, STATUSES, isExamSubject, num, round2, scaleOf, gradeFor, passMarksOf, partsOf, paperEndsAt, marksClosedReason,
  subjectTeachers, teaches, findExam, actorOf,
};
