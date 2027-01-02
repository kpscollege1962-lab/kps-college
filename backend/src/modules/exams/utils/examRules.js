const { Op } = require('sequelize');
const { TimetableSlot, ClassGroup, Section, Subject, Staff, StaffPosting, ExamPaperTeacher, SubjectLevelPaper, Exam } = require('../../../models');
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

// Pass % of a paper: its own (date sheet, step 56), else the exam's.
const passPercentOf = (paper, exam) => num(paper.pass_percent) ?? num(exam.pass_percent);

// Pass marks of a paper: its pass % of its total, rounded up to whole marks (33% of 50 = 16.5 -> 17).
// Old own pass marks (before step 56) still count when the paper has no pass %.
const passMarksOf = (paper, exam) => {
  if (num(paper.pass_percent) === null && num(paper.pass_marks) !== null) return num(paper.pass_marks);
  return Math.ceil(round2((num(paper.total_marks) * passPercentOf(paper, exam)) / 100));
};

// Pages of a checked answer copy (step 57): the answer sheet has 4 pages, a continuation sheet 4
// (double) or 2 (single). `nos` = the continuation sheet numbers entered in the hall, `singles` =
// those that are single. The upload must have exactly `expected` pages.
const ANSWER_SHEET_PAGES = 4;
const CONTINUATION_PAGES = { double: 4, single: 2 };
// A continuation sheet number starting with S is a SINGLE sheet (2 pages), one starting with D a
// DOUBLE sheet (4 pages) (client, 31 Dec 2026); other numbers follow the D / S switch of the Exam
// hall page (default double). Front copy: exams/utils/sheetPages.js isSingleNo.
const isSingleNo = (n, singles = []) => {
  const text = String(n ?? '').trim();
  if (/^s/i.test(text)) return true;
  if (/^d/i.test(text)) return false;
  return singles.some((x) => String(x).trim().toLowerCase() === text.toLowerCase());
};
// `onPaper` (step 74): the paper is answered on the question paper itself, so its printed pages
// take the place of the answer sheet: { pages } = the pages of the student's copy, pages null =
// not known yet (no serial number given) and nothing can be counted (expected null).
const sheetPagesOf = (nos = [], singles = [], onPaper = null) => {
  const list = nos ?? [];
  const singlesCount = list.filter((n) => isSingleNo(n, singles ?? [])).length;
  const doubles = list.length - singlesCount;
  const base = onPaper ? onPaper.pages : ANSWER_SHEET_PAGES;
  return {
    answerSheet: base, onPaper: Boolean(onPaper), doubles, singles: singlesCount,
    expected: base === null ? null : base + doubles * CONTINUATION_PAGES.double + singlesCount * CONTINUATION_PAGES.single,
  };
};
// "answer sheet 4 + 2 double continuation sheets (8) + 1 single (2)"
const sheetPagesText = (p) => [
  `${p.onPaper ? 'question paper' : 'answer sheet'} ${p.answerSheet}`,
  p.doubles ? `${p.doubles} double continuation sheet${p.doubles === 1 ? '' : 's'} (${p.doubles * CONTINUATION_PAGES.double})` : null,
  p.singles ? `${p.singles} single continuation sheet${p.singles === 1 ? '' : 's'} (${p.singles * CONTINUATION_PAGES.single})` : null,
].filter(Boolean).join(' + ');

// The parts of a paper's total. Weightage (step 65): `att` marks for attendance (from the daily
// register) and `perf` for class performance, NULL / 0 = not used; the rest (`core`) is the paper
// itself. The core splits (step 32) into Objective / Oral (`obj`) and Subjective (`subj`): obj_marks
// NULL / 0 = all subjective. `split` = both core parts > 0 (two mark boxes); `weighted` = att or perf.
const partsOf = (paper) => {
  const total = num(paper.total_marks ?? paper.totalMarks) ?? 0;
  const pick = (a, b) => Math.max(0, num(paper[a] ?? paper[b]) ?? 0);
  const att = Math.min(total, pick('attendance_marks', 'attendanceMarks'));
  const perf = Math.min(round2(total - att), pick('performance_marks', 'performanceMarks'));
  const core = round2(total - att - perf);
  const obj = Math.min(core, pick('obj_marks', 'objMarks'));
  const subj = round2(core - obj);
  return {
    total, att, perf, core, obj, subj,
    split: obj > 0 && subj > 0, only: obj > 0 && subj === 0 ? 'obj' : 'subj', weighted: att > 0 || perf > 0,
  };
};

// A student's whole-paper marks from the parts entered ({ obj, subj, att, perf }): null until
// every part the paper has is entered.
const paperTotalOf = (parts, got) => {
  const need = [];
  if (parts.split) need.push(got.obj, got.subj);
  else need.push(parts.only === 'obj' ? got.obj : got.subj);
  if (parts.att > 0) need.push(got.att);
  if (parts.perf > 0) need.push(got.perf);
  if (need.some((v) => v === null || v === undefined)) return null;
  return round2(need.reduce((a, b) => a + Number(b), 0));
};

// "Who teaches what" from the timetable for a campus + session:
//   Map `${classGroupId}-${sectionId}-${subjectId}` -> [{ id, name }] (staff)
// `withParts` (default on): an exam paper of a subject (English Grammar of English, Examination →
// Subject papers, step 39) gets that subject's teachers in each class + section. `withAppointed`
// (default the same): who enters a paper's marks in a section as set on Subject papers
// (exam_paper_teachers) replaces them: a named teacher (still posted at the campus), or nobody =
// the exam office. Lecture passes withParts false (nothing to teach); class tests pass
// withAppointed false (their own timetable classes only).
// subjectTeachers over every session taught now: two sessions may be active together after a
// partial promotion (9th held back in 2026, the promoted 8th in 2027's 9th); class ids say the
// session, so the maps simply join. -> { map, sessionIds }
const subjectTeachersNow = async (campusId, options) => {
  const { sessionIdsFor } = require('../../../utils/currentSession');
  const sessionIds = await sessionIdsFor(null);
  const { teachingClasses } = require('../../../utils/runningClasses');
  const [maps, live] = await Promise.all([
    Promise.all(sessionIds.map((id) => subjectTeachers(campusId, id, options))),
    teachingClasses(campusId),
  ]);
  // only classes taught now: an emptied class of the older session (everyone promoted) drops out
  const map = new Map(maps.flatMap((m) => [...m]).filter(([key]) => live.has(Number(key.split('-')[0]))));
  return { map, sessionIds };
};

const subjectTeachers = async (campusId, sessionId, { withParts = true, withAppointed = withParts } = {}) => {
  const slots = await TimetableSlot.findAll({
    where: { temp_id: 0 }, // the normal timetable, never a temporary one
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
  if (withAppointed && !parts.length) { await addAppointed(out, campusId, sessionId); return out; }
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
  if (withAppointed) await addAppointed(out, campusId, sessionId);
  return out;
};

// Subject papers appointments of the campus's sections this session (step 39): a teacher
// replaces the timetable teachers of that paper + section; NULL = the exam office (nobody). A
// teacher no longer posted at the campus is skipped (the timetable teacher counts again).
const addAppointed = async (out, campusId, sessionId) => {
  const rows = await ExamPaperTeacher.findAll({
    where: { campus_id: campusId },
    attributes: ['section_id', 'subject_id', 'staff_id'],
    include: [
      { model: Section, as: 'section', required: true, attributes: ['id', 'class_group_id'],
        include: [{ model: ClassGroup, as: 'classGroup', required: true, attributes: [], where: { campus_id: campusId, session_id: sessionId } }] },
      { model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] },
    ],
  });
  if (!rows.length) return;
  const staffIds = rows.map((r) => r.staff_id).filter(Boolean);
  const posted = new Set(staffIds.length ? (await StaffPosting.findAll({
    where: { campus_id: campusId, staff_id: staffIds, is_active: true }, attributes: ['staff_id'], raw: true,
  })).map((p) => p.staff_id) : []);
  for (const r of rows) {
    const key = `${r.section.class_group_id}-${r.section_id}-${r.subject_id}`;
    if (r.staff_id == null) out.delete(key);
    else if (posted.has(r.staff_id) && r.staff) out.set(key, [{ id: r.staff.id, name: r.staff.full_name }]);
  }
};

// The exam papers of every subject per class level (Subject papers, step 39):
//   Map `${subjectId}-${level}` -> [{ id, name }] (paper subjects, in order).
// No entry = one paper, the subject itself.
const levelPaperMap = async (options = {}) => {
  const rows = await SubjectLevelPaper.findAll({
    include: [{ model: Subject, as: 'paper', required: true, attributes: ['id', 'name', 'used_for'] }],
    order: [['subject_id', 'ASC'], ['level', 'ASC'], ['sort_order', 'ASC'], ['id', 'ASC']],
    ...options,
  });
  const map = new Map();
  for (const r of rows) {
    const key = `${r.subject_id}-${r.level}`;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({ id: r.paper.id, name: r.paper.name, usedFor: r.paper.used_for });
  }
  return map;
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
  DEFAULT_GRADE_SCALE, KINDS, STATUSES, isExamSubject, num, round2, scaleOf, gradeFor, passMarksOf, passPercentOf, sheetPagesOf, sheetPagesText, isSingleNo, ANSWER_SHEET_PAGES, CONTINUATION_PAGES, partsOf, paperTotalOf, paperEndsAt, marksClosedReason,
  subjectTeachers, subjectTeachersNow, levelPaperMap, teaches, findExam, actorOf,
};
