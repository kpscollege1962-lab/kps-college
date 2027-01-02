// Home dashboards: a row of headline numbers + ONE row of graphs, per kind of user.
//   office  - students, staff, today's attendance, attendance over the last register days, students
//             by level (money comes from /finance/dashboard, shown only to finance readers)
//   teacher - today's periods, classes, hand-ins to check, form class; work posted (2 weeks),
//             hand-ins per class + subject, the form class's attendance
//   student - attendance this month, homework, fees owed, the last published result
// Counts only; every block is computed from the signed-in person / campus scope.
const { Op, fn, col, literal } = require('sequelize');
const {
  Campus, ClassGroup, Section, Enrollment, StaffPosting,
  AttendanceSession, AttendanceRecord, Homework, HomeworkSubmission, Subject, FeeChallan, Exam, ExamCandidate,
} = require('../../../models');
const { currentSession, sessionIdsFor } = require('../../../utils/currentSession');
const { teachingClasses } = require('../../../utils/runningClasses');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');
const { listMyTimetable } = require('../../teacher/services/myTimetable.service');
const { listMyFormMasterClasses } = require('../../teacher/utils/formMaster');
const { getMyStaffRecord } = require('../../teacher/utils/myStaff');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');
const { myHomeworkSummary } = require('../../homework/services/studentHomework.service');
const { myResult } = require('../../exams/services/myExams.service');

const LEVELS = ['pre_primary', 'primary', 'middle', 'secondary', 'higher_secondary'];
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localToday(d);
};
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

const activeSession = async (campusId = null) => {
  const s = await currentSession(campusId);
  if (!s) throw new ApiError(404, 'No active academic session is configured');
  return s;
};

// present / absent / late / leave of SUBMITTED registers, per date, for the given filter
const attendanceByDate = async (where, fromDate, toDate) => {
  const rows = await AttendanceRecord.findAll({
    attributes: [[col('attendanceSession.date'), 'date'], 'status', [fn('COUNT', col('AttendanceRecord.id')), 'n']],
    include: [{
      model: AttendanceSession, as: 'attendanceSession', attributes: [], required: true,
      where: { ...where, status: 'submitted', date: { [Op.between]: [fromDate, toDate] } },
    }],
    group: [col('attendanceSession.date'), 'status'],
    raw: true,
  });
  const byDate = new Map();
  for (const r of rows) {
    const d = String(r.date).slice(0, 10);
    if (!byDate.has(d)) byDate.set(d, { date: d, present: 0, absent: 0, late: 0, leave: 0 });
    byDate.get(d)[r.status] = Number(r.n);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
};
const withRate = (d) => {
  const total = d.present + d.absent + d.late + d.leave;
  return { ...d, total, presentRate: pct(d.present + d.late, total) };
};

// ── Office ──────────────────────────────────────────────────────────────────────────────────
const officeDashboard = async ({ campusIds }) => {
  await activeSession(campusIds?.length === 1 ? campusIds[0] : null);
  // Two sessions may be active together (a class held back at promotion): every active student
  // counts (a student has one active enrollment) and every class taught now has a register.
  const [sessionIds, live] = await Promise.all([sessionIdsFor(null), teachingClasses(campusIds?.length === 1 ? campusIds[0] : null)]);
  const today = localToday();
  const ids = campusIds ?? (await Campus.findAll({ attributes: ['id'], raw: true })).map((c) => c.id);
  const [enrolled, staffRows, sections, todaySessions, recent] = await Promise.all([
    Enrollment.findAll({
      where: { campus_id: ids, session_id: sessionIds, status: 'active' },
      attributes: [[col('classGroup.academic_level'), 'level'], [fn('COUNT', col('Enrollment.id')), 'n']],
      include: [{ model: ClassGroup, as: 'classGroup', attributes: [] }],
      group: [col('classGroup.academic_level')],
      raw: true,
    }),
    StaffPosting.findAll({ where: { campus_id: ids, is_active: 1 }, attributes: [[fn('COUNT', literal('DISTINCT staff_id')), 'n']], raw: true }),
    Section.count({ include: [{ model: ClassGroup, as: 'classGroup', required: true, where: { campus_id: ids, id: [...live.keys()] } }] }),
    AttendanceSession.findAll({ where: { campus_id: ids, date: today }, attributes: ['status'], raw: true }),
    attendanceByDate({ campus_id: ids }, addDays(today, -20), today),
  ]);
  const byLevel = LEVELS.map((level) => ({ level, count: Number(enrolled.find((r) => r.level === level)?.n ?? 0) })).filter((l) => l.count > 0);
  const todayRow = recent.find((r) => r.date === today) ?? { date: today, present: 0, absent: 0, late: 0, leave: 0 };
  return {
    today,
    students: byLevel.reduce((s, l) => s + l.count, 0),
    staff: Number(staffRows[0]?.n ?? 0),
    byLevel,
    attendance: {
      ...withRate(todayRow),
      sections,
      submitted: todaySessions.filter((s) => s.status === 'submitted').length,
      started: todaySessions.length,
    },
    attendanceDays: recent.slice(-7).map(withRate),
  };
};

// ── Teacher ─────────────────────────────────────────────────────────────────────────────────
const teacherDashboard = async (userId, campusId) => {
  await activeSession(campusId);
  const sessionIds = await sessionIdsFor(null); // the teacher's classes of every active session
  const today = localToday();
  const staff = await getMyStaffRecord(userId);
  const [timetable, formClasses] = await Promise.all([
    listMyTimetable(userId, campusId),
    listMyFormMasterClasses(userId, campusId),
  ]);
  const teaching = timetable.filter((e) => !e.isAssembly);
  const periodsToday = teaching.filter((e) => !e.coveredBy).length;
  const classKeys = new Map();
  for (const e of teaching.filter((x) => !x.rotaFor)) {
    classKeys.set(`${e.classGroupId}-${e.sectionId}`, { classGroupId: e.classGroupId, sectionId: e.sectionId, className: e.className, sectionName: e.sectionName });
  }

  // work posted over the last 14 days, per assigned date
  const from = addDays(today, -13);
  const posted = await Homework.findAll({
    where: { campus_id: campusId, session_id: sessionIds, staff_id: staff.id, assigned_date: { [Op.between]: [from, today] } },
    attributes: ['id', 'type', 'assigned_date', 'class_group_id', 'section_id', 'subject_id'],
    include: [
      { model: ClassGroup, as: 'classGroup', attributes: ['name', 'level'] },
      { model: Section, as: 'section', attributes: ['name'] },
      { model: Subject, as: 'subject', attributes: ['name'] },
    ],
  });
  const days = [];
  for (let d = from; d <= today; d = addDays(d, 1)) {
    if (new Date(`${d}T12:00:00`).getDay() === 0) continue; // Sunday
    days.push({ date: d, classwork: 0, homework: 0, special: 0 });
  }
  for (const h of posted) {
    const row = days.find((x) => x.date === String(h.assigned_date).slice(0, 10));
    if (row) row[h.type] += 1;
  }

  // hand-ins for that homework (and special assignments), per class + section + subject: handed in / expected
  const hws = posted.filter((h) => h.type === 'homework' || h.type === 'special');
  const [subs, sizes, toCheck] = await Promise.all([
    hws.length ? HomeworkSubmission.findAll({ where: { homework_id: hws.map((h) => h.id) }, attributes: ['homework_id'], raw: true }) : [],
    hws.length ? Enrollment.findAll({
      where: { session_id: sessionIds, status: 'active', section_id: [...new Set(hws.map((h) => h.section_id))] },
      attributes: ['section_id', [fn('COUNT', col('id')), 'n']], group: ['section_id'], raw: true,
    }) : [],
    HomeworkSubmission.count({
      where: { status: 'submitted' },
      include: [{ model: Homework, as: 'homework', required: true, where: { staff_id: staff.id, campus_id: campusId, session_id: sessionIds } }],
    }),
  ]);
  const subCount = new Map();
  for (const s of subs) subCount.set(s.homework_id, (subCount.get(s.homework_id) ?? 0) + 1);
  const sizeOf = new Map(sizes.map((r) => [r.section_id, Number(r.n)]));
  const groups = new Map();
  for (const h of hws) {
    const key = `${h.class_group_id}-${h.section_id}-${h.subject_id}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key, level: h.classGroup?.level ?? 0,
        className: h.classGroup?.name, sectionName: h.section?.name, subject: h.subject?.name,
        handedIn: 0, expected: 0,
      });
    }
    const g = groups.get(key);
    g.handedIn += subCount.get(h.id) ?? 0;
    g.expected += sizeOf.get(h.section_id) ?? 0;
  }
  const handIns = [...groups.values()]
    .map((g) => ({ ...g, rate: pct(g.handedIn, g.expected) }))
    .sort((a, b) => a.level - b.level || String(a.sectionName).localeCompare(String(b.sectionName)) || String(a.subject).localeCompare(String(b.subject)));

  // the form class (Period 1): attendance of its last register days
  const form = formClasses.find((f) => !f.viaRota) ?? formClasses[0] ?? null;
  const formAttendance = form
    ? (await attendanceByDate({ campus_id: campusId, section_id: form.sectionId }, addDays(today, -20), today)).slice(-7).map(withRate)
    : [];

  return {
    today,
    periodsToday,
    classes: classKeys.size,
    toCheck,
    formClass: form ? { classGroupId: form.classGroupId, sectionId: form.sectionId, className: form.className, sectionName: form.sectionName } : null,
    posted: days,
    handIns,
    formAttendance,
  };
};

// ── Student ─────────────────────────────────────────────────────────────────────────────────
const studentDashboard = async (userId) => {
  const { enrollment, activeSession: session } = await getMyActiveEnrollment(userId);
  const today = localToday();
  const monthStart = `${today.slice(0, 7)}-01`;
  // what is still owed on the session before (promoted) is paid now too
  const { olderOf } = require('../../fees/utils/movedOn');
  const feeEnrollments = [enrollment.id, ...((await olderOf([enrollment])).get(enrollment.id) ?? []).map((o) => o.id)];
  const [records, homework, challans, exams] = await Promise.all([
    AttendanceRecord.findAll({
      where: { student_id: enrollment.student_id },
      attributes: ['status'],
      include: [{ model: AttendanceSession, as: 'attendanceSession', attributes: [], required: true, where: { status: 'submitted', date: { [Op.between]: [monthStart, today] } } }],
      raw: true,
    }),
    myHomeworkSummary(userId),
    FeeChallan.findAll({ where: { enrollment_id: feeEnrollments, status: ['unpaid', 'partial', 'overdue'] }, attributes: ['total_amount', 'paid_amount', 'due_date'], raw: true }),
    Exam.findAll({ where: { campus_id: enrollment.campus_id, session_id: session.id, status: 'published' }, order: [['start_date', 'DESC'], ['id', 'DESC']], attributes: ['id'], raw: true }),
  ]);
  const att = { present: 0, absent: 0, late: 0, leave: 0 };
  for (const r of records) att[r.status] += 1;
  const owed = challans.reduce((s, c) => s + Math.max(0, Number(c.total_amount) - Number(c.paid_amount)), 0);
  const nextDue = challans.map((c) => String(c.due_date).slice(0, 10)).sort()[0] ?? null;

  let result = null;
  for (const e of exams) {
    if (!(await ExamCandidate.count({ where: { exam_id: e.id, enrollment_id: enrollment.id } }))) continue;
    try {
      const r = await myResult(userId, e.id);
      result = {
        examId: r.exam.id, examName: r.exam.name, percent: r.row.percent, grade: r.row.grade, result: r.row.result,
        subjects: r.row.subjects
          .filter((s) => s.attendance !== 'exempt')
          .map((s) => ({ subject: s.subject, marks: s.marks, totalMarks: s.totalMarks, percent: s.totalMarks ? pct(Number(s.marks ?? 0), Number(s.totalMarks)) : null, passed: s.passed })),
      };
      break;
    } catch { /* no result row for this exam: try the one before */ }
  }

  return {
    today,
    attendance: withRate({ date: monthStart, ...att }),
    homework,
    fees: { owed: Math.round(owed * 100) / 100, open: challans.length, nextDue },
    result,
  };
};

module.exports = { officeDashboard, teacherDashboard, studentDashboard };
