const { Exam, ExamPaper, Enrollment, Student, ClassGroup, Section, ExamCandidate } = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const { currentSession, sessionOfClass } = require('../../../utils/currentSession');
const ApiError = require('../../../utils/ApiError');
const { round2 } = require('../utils/examRules');
const { classResults } = require('./results.service');
const { isMyFormMasterClass } = require('../../teacher/utils/formMaster');
const { examDto } = require('./exams.service');

// Progress reports (step 38): how a student did over the session's exams.
//   - a student: their OWN progress (published exams only): every exam's %, grade, result and
//     positions, each subject across the exams, and their class tests / quizzes;
//   - a form master (Period 1): the students of their own class + section;
//   - the exam office / readers (read ExamResults): any class or student, also exams whose result
//     is not published yet (marked "not published").
const examsOfClass = async (campusId, sessionId, classGroupId, { publishedOnly }) => {
  const exams = await Exam.findAll({
    where: { campus_id: campusId, session_id: sessionId, ...(publishedOnly ? { status: 'published' } : { status: ['scheduled', 'marking', 'published'] }) },
    order: [['start_date', 'ASC'], ['id', 'ASC']],
  });
  const withPapers = new Set((await ExamPaper.findAll({ where: { exam_id: exams.map((e) => e.id), class_group_id: classGroupId }, attributes: ['exam_id'], group: ['exam_id'], raw: true }))
    .map((r) => r.exam_id));
  return exams.filter((e) => withPapers.has(e.id));
};

const trendOf = (values) => {
  const v = values.filter((x) => x !== null && x !== undefined);
  if (v.length < 2) return null;
  const diff = round2(v[v.length - 1] - v[v.length - 2]);
  return { change: diff, direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same' };
};

// One student: exams + subjects across them.
// issuedOnly (the student themselves): only exams whose DMCs are issued for their class (step 54)
const studentProgress = async (enrollment, { publishedOnly = true, issuedOnly = false } = {}) => {
  let exams = await examsOfClass(enrollment.campus_id, enrollment.session_id, enrollment.class_group_id, { publishedOnly });
  if (issuedOnly) {
    const issued = await require('../../signatures/services/signatures.service').issuedExamIds(exams.map((e) => e.id), enrollment.class_group_id);
    exams = exams.filter((e) => issued.has(e.id));
  }
  const shown = [];
  const subjects = new Map(); // subjectId -> { subject, byExam }
  for (const exam of exams) {
    const data = await classResults(exam, enrollment.class_group_id);
    const row = data.rows.find((r) => r.enrollmentId === enrollment.id);
    if (!row) continue; // left out of that exam
    const sectionRows = data.rows.filter((r) => r.sectionId === row.sectionId);
    shown.push({
      ...examDto(exam),
      obtained: row.obtained, max: row.max, percent: row.result === 'pending' ? null : row.percent, grade: row.grade, result: row.result,
      classPosition: row.classPosition, sectionPosition: row.sectionPosition, classSize: data.rows.length, sectionSize: sectionRows.length,
      failedSubjects: row.failedSubjects,
    });
    for (const s of row.subjects) {
      if (!subjects.has(s.subjectId)) subjects.set(s.subjectId, { subjectId: s.subjectId, subject: s.subject, byExam: {} });
      subjects.get(s.subjectId).byExam[exam.id] = {
        marks: s.marks, totalMarks: s.totalMarks, percent: s.percent, grade: s.grade, passed: s.passed, attendance: s.attendance,
      };
    }
  }
  const subjectRows = [...subjects.values()].sort((a, b) => String(a.subject).localeCompare(String(b.subject))).map((s) => {
    const values = shown.map((e) => s.byExam[e.id]?.percent ?? null);
    const got = values.filter((v) => v !== null);
    return { ...s, average: got.length ? round2(got.reduce((a, v) => a + v, 0) / got.length) : null, trend: trendOf(values) };
  });
  const percents = shown.map((e) => e.percent);
  const got = percents.filter((v) => v !== null);
  return {
    exams: shown,
    subjects: subjectRows,
    average: got.length ? round2(got.reduce((a, v) => a + v, 0) / got.length) : null,
    trend: trendOf(percents),
    best: subjectRows.filter((s) => s.average !== null).sort((a, b) => b.average - a.average)[0]?.subject ?? null,
    weakest: subjectRows.filter((s) => s.average !== null).sort((a, b) => a.average - b.average)[0]?.subject ?? null,
  };
};

const studentInfo = async (enrollment) => {
  const [student, cls, section] = await Promise.all([
    Student.findByPk(enrollment.student_id, { attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'photo_url'] }),
    ClassGroup.findByPk(enrollment.class_group_id, { attributes: ['id', 'name', 'level'] }),
    Section.findByPk(enrollment.section_id, { attributes: ['id', 'name'] }),
  ]);
  return {
    enrollmentId: enrollment.id,
    student: { id: student?.id, fullName: student?.full_name, fatherName: student?.father_name, grNo: student?.gr_no, photoUrl: student?.photo_url ?? null },
    classGroupId: cls?.id, className: cls?.name, sectionId: section?.id, sectionName: section?.name, classNo: enrollment.class_no,
  };
};

const assertMayRead = async (campusId, actor, classGroupId, sectionId) => {
  if (actor.readResults) return;
  if (!sectionId || !(await isMyFormMasterClass(actor.userId, campusId, classGroupId, sectionId))) {
    throw new ApiError(403, 'Only the exam office or the form master of this class can see its progress reports');
  }
};

const activeSessionId = async (sessionId, campusId = null) => sessionId ?? (await currentSession(campusId))?.id;

// A class + section: each student's % in every exam, their average and trend.
const sectionProgress = async (campusId, actor, { classGroupId, sectionId, sessionId }) => {
  await assertMayRead(campusId, actor, classGroupId, sectionId);
  // a class belongs to one session: its own wins over the picked one
  const sid = (await sessionOfClass(classGroupId)) ?? await activeSessionId(sessionId, campusId);
  const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: campusId, session_id: sid }, attributes: ['id', 'name', 'level'] });
  if (!cls) throw new ApiError(404, 'Class not found in the session');
  const publishedOnly = !actor.readResults;
  const exams = await examsOfClass(campusId, sid, classGroupId, { publishedOnly });
  const enrollments = await Enrollment.findAll({
    where: { campus_id: campusId, session_id: sid, class_group_id: classGroupId, ...(sectionId ? { section_id: sectionId } : {}), status: STUDIED_SESSION },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
    order: [[{ model: Section, as: 'section' }, 'name', 'ASC'], ['class_no', 'ASC']],
  });
  const per = new Map(enrollments.map((e) => [e.id, {}]));
  const shown = [];
  for (const exam of exams) {
    const data = await classResults(exam, classGroupId);
    shown.push({ ...examDto(exam) });
    for (const r of data.rows) {
      if (!per.has(r.enrollmentId)) continue;
      per.get(r.enrollmentId)[exam.id] = {
        percent: r.result === 'pending' ? null : r.percent, grade: r.grade, result: r.result, classPosition: r.classPosition, sectionPosition: r.sectionPosition,
      };
    }
  }
  const lastRoll = exams.length ? new Map((await ExamCandidate.findAll({ where: { exam_id: exams[exams.length - 1].id }, attributes: ['enrollment_id', 'roll_no'], raw: true }))
    .map((c) => [c.enrollment_id, c.roll_no])) : new Map();
  const rows = enrollments.map((e) => {
    const results = per.get(e.id);
    const values = shown.map((x) => results[x.id]?.percent ?? null);
    const got = values.filter((v) => v !== null);
    return {
      enrollmentId: e.id, classNo: e.class_no, sectionId: e.section_id, sectionName: e.section?.name, rollNo: lastRoll.get(e.id) ?? null,
      student: { id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name, grNo: e.student?.gr_no },
      results,
      average: got.length ? round2(got.reduce((a, v) => a + v, 0) / got.length) : null,
      trend: trendOf(values),
    };
  });
  return { classInfo: { id: cls.id, name: cls.name, level: cls.level }, sectionId: sectionId ?? null, exams: shown, rows, publishedOnly };
};

// One student (office / form master).
const oneStudentProgress = async (campusId, actor, enrollmentId) => {
  const enrollment = await Enrollment.findOne({ where: { id: enrollmentId, campus_id: campusId } });
  if (!enrollment) throw new ApiError(404, 'Student not found at this campus');
  await assertMayRead(campusId, actor, enrollment.class_group_id, enrollment.section_id);
  return { ...(await studentInfo(enrollment)), ...(await studentProgress(enrollment, { publishedOnly: !actor.readResults })) };
};

module.exports = { studentProgress, studentInfo, sectionProgress, oneStudentProgress };
