// Paper weightage (step 65): part of a paper's total is given for attendance and for class
// performance. The attendance part is worked out from the daily register: the share of register
// days the student was present (present + late out of the days marked) times the attendance marks,
// rounded to whole marks. The teacher may change it before the award list is submitted.
const { sequelize, Exam, ExamPaper, ExamMark, ExamAwardList, Enrollment } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { num, round2, partsOf, paperTotalOf } = require('./examRules');
const { localToday } = require('../../rota/utils/localDate');

const day = (d) => (d ? String(d).slice(0, 10) : null);

// The days the attendance marks count: from the day after the previous exam of the campus +
// session ended (or the session start) up to this exam's end (its last paper / today when no end).
const attendanceWindow = async (exam, transaction) => {
  const when = (e) => `${day(e.start_date) ?? '9999-12-31'}-${String(e.id).padStart(9, '0')}`;
  const all = (await Exam.findAll({
    where: { campus_id: exam.campus_id, session_id: exam.session_id },
    attributes: ['id', 'start_date', 'end_date'], transaction,
  })).sort((a, b) => when(a).localeCompare(when(b)));
  const at = all.findIndex((e) => e.id === exam.id);
  const prev = at > 0 ? all[at - 1] : null;
  const from = prev ? (day(prev.end_date) ?? day(prev.start_date) ?? '1900-01-01') : '1900-01-01';
  let to = day(exam.end_date);
  if (!to) {
    const last = await ExamPaper.max('paper_date', { where: { exam_id: exam.id }, transaction });
    to = day(last) ?? localToday();
  }
  return { from, to };
};

// studentId -> { present, days } over the window, at the exam's campus + session
const presenceOf = async (exam, studentIds, transaction) => {
  if (!studentIds.length) return new Map();
  const { from, to } = await attendanceWindow(exam, transaction);
  const rows = await sequelize.query(
    `SELECT r.student_id sid, SUM(r.status IN ('present','late')) p, COUNT(*) n
       FROM attendance_records r JOIN attendance_sessions a ON a.id = r.attendance_session_id
      WHERE a.campus_id = :campus AND a.session_id = :session AND a.date > :from AND a.date <= :to AND r.student_id IN (:ids)
      GROUP BY r.student_id`,
    { replacements: { campus: exam.campus_id, session: exam.session_id, from, to, ids: studentIds }, type: sequelize.QueryTypes.SELECT, transaction },
  );
  return new Map(rows.map((r) => [Number(r.sid), { present: Number(r.p), days: Number(r.n) }]));
};

// the automatic attendance marks of one student (null = no register days to go by)
const autoMarks = (parts, presence) => {
  if (!(parts.att > 0) || !presence || !presence.days) return null;
  return Math.min(parts.att, Math.round((presence.present / presence.days) * parts.att));
};

// enrollmentId -> automatic attendance marks (only when the paper has an attendance part)
const autoAttendanceFor = async (exam, paper, enrollments, transaction) => {
  const parts = partsOf(paper);
  const out = new Map();
  if (!(parts.att > 0)) return out;
  const presence = await presenceOf(exam, [...new Set(enrollments.map((e) => e.student_id))], transaction);
  for (const e of enrollments) out.set(e.id, autoMarks(parts, presence.get(e.student_id)));
  return out;
};

// A paper's weightage is about to change from `before` to `after` (partsOf of each): the stored
// marks must still fit (409 otherwise), parts no longer used are cleared, a missing attendance part
// is filled from the register and each whole-paper mark is added up again (null until complete).
// Refused (409) once an award list of the paper is submitted.
const refitPaperMarks = async (exam, paper, before, after, transaction) => {
  const changed = before.att !== after.att || before.perf !== after.perf;
  if (changed) {
    const submitted = await ExamAwardList.count({ where: { exam_paper_id: paper.id, status: 'submitted' }, transaction });
    if (submitted) throw new ApiError(409, 'An award list of this paper is submitted: ask the exam office to unlock it before changing the attendance / class performance marks');
  }
  if (!before.weighted && !after.weighted) return;
  const rows = await ExamMark.findAll({ where: { exam_paper_id: paper.id }, transaction });
  if (!rows.length) return;
  const over = (v, max) => v !== null && v > max;
  for (const m of rows) {
    if (m.attendance !== 'present') continue;
    const obj = num(m.obj_obtained);
    const subj = num(m.subj_obtained);
    const att = num(m.attendance_obtained);
    const perf = num(m.performance_obtained);
    if (over(obj, after.obj) || over(subj, after.subj)) throw new ApiError(409, `Some students already have more marks in the paper than the new ${after.core} marks of the paper part allow`);
    if (after.att > 0 && over(att, after.att)) throw new ApiError(409, `Some students already have more than ${after.att} attendance marks`);
    if (after.perf > 0 && over(perf, after.perf)) throw new ApiError(409, `Some students already have more than ${after.perf} class performance marks`);
  }
  const enrollments = await Enrollment.findAll({ where: { id: rows.map((m) => m.enrollment_id) }, attributes: ['id', 'student_id'], transaction });
  const auto = await autoAttendanceFor(exam, { ...paper.get({ plain: true }), attendance_marks: after.att, performance_marks: after.perf, total_marks: after.total, obj_marks: after.obj }, enrollments, transaction);
  for (const m of rows) {
    const present = m.attendance === 'present';
    const got = {
      obj: num(m.obj_obtained),
      subj: num(m.subj_obtained),
      att: present && after.att > 0 ? (num(m.attendance_obtained) ?? auto.get(m.enrollment_id) ?? null) : null,
      perf: present && after.perf > 0 ? num(m.performance_obtained) : null,
    };
    // a one-box mark stored only in `marks` (before step 32) is the paper part
    if (got.obj === null && got.subj === null && num(m.marks) !== null && !before.weighted) {
      if (after.only === 'obj') got.obj = num(m.marks); else got.subj = num(m.marks);
    }
    const marks = present ? paperTotalOf(after, got) : null;
    // nothing entered yet for this student: leave the row alone (only a sheet number on it)
    const empty = present && got.obj === null && got.subj === null && got.perf === null && num(m.marks) === null && num(m.attendance_obtained) === null;
    await m.update({
      obj_obtained: got.obj, subj_obtained: got.subj,
      attendance_obtained: empty ? null : got.att, performance_obtained: got.perf,
      marks: empty ? null : marks,
    }, { transaction });
  }
};

// Office or the paper's teacher: just the weightage of one paper (the award list page)
const weightageValues = ({ attendanceMarks, performanceMarks }, totalMarks, objMarks) => {
  const val = (v) => (v === null || v === undefined || v === '' ? 0 : Number(v));
  const att = val(attendanceMarks);
  const perf = val(performanceMarks);
  const total = Number(totalMarks);
  if (!(att >= 0) || !(perf >= 0)) throw new ApiError(422, 'Attendance and class performance marks cannot be below 0');
  if (Math.round(att * 100) !== att * 100 || Math.round(perf * 100) !== perf * 100) throw new ApiError(422, 'Marks can have at most 2 decimals');
  if (round2(att + perf) >= total) throw new ApiError(422, `Attendance + class performance marks must be less than the paper's ${total} marks (the rest is the paper itself)`);
  const obj = val(objMarks);
  if (obj > round2(total - att - perf)) throw new ApiError(422, `The Objective / Oral part (${obj}) is more than the paper part left (${round2(total - att - perf)}): lower it on the date sheet first`);
  return { attendance_marks: att || null, performance_marks: perf || null };
};

module.exports = { attendanceWindow, presenceOf, autoMarks, autoAttendanceFor, refitPaperMarks, weightageValues };
