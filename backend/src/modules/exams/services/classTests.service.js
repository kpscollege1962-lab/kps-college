const { Op } = require('sequelize');
const {
  sequelize, ClassTest, ClassTestMark, ExamPaper, Exam, ClassGroup, Section, Subject, Staff, Enrollment, Student, PortalNotice,
} = require('../../../models');
const { currentSession, sessionIdsFor } = require('../../../utils/currentSession');
const ApiError = require('../../../utils/ApiError');
const { num, round2, subjectTeachers, subjectTeachersNow, teaches } = require('../utils/examRules');
const { localToday } = require('../../rota/utils/localDate');
const { teachingClasses, sessionsIn } = require('../../../utils/runningClasses');
const { clean: cleanNotice } = require('../../requests/services/notices.service');

// Class tests and quizzes (step 38): a TEMPORARY arrangement any teacher makes for a class +
// section and a subject they teach (timetable), outside the exam date sheet. The exam office
// (manage ClassTest) arranges / changes / cancels any. Rules:
//   - date today or later (moving a test also); never on a day the class writes an exam paper;
//   - the same section cannot have two tests at overlapping times (no time = the same subject
//     cannot have two tests that day);
//   - marks (optional) once the test day has come; students see their tests and marks (My exams).
const day = (d) => (d ? String(d).slice(0, 10) : null);
const time = (t) => (t ? String(t).slice(0, 5) : null);
const longDay = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const clock = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const minutes = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
const KIND = { test: 'Class test', quiz: 'Quiz' };

const INCLUDE = [
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
  { model: Section, as: 'section', attributes: ['id', 'name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name'] },
  { model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] },
];

// { id (the current session), ids (every active session: two may be active together after a
// partial promotion; a class id says its session, a test takes the session of its class) }
const activeSession = async (campusId) => {
  const s = await currentSession(campusId);
  if (!s) throw new ApiError(409, 'There is no active session');
  const ids = await sessionIdsFor(null);
  return { id: s.id, ids: ids.length ? ids : [s.id] };
};

const testDto = (t, actor, extra = {}) => ({
  id: t.id,
  kind: t.kind,
  kindLabel: KIND[t.kind],
  title: t.title,
  topic: t.topic,
  date: day(t.test_date),
  startTime: time(t.start_time),
  durationMinutes: t.duration_minutes,
  totalMarks: num(t.total_marks),
  status: t.status,
  cancelReason: t.cancel_reason,
  classGroupId: t.class_group_id,
  className: t.classGroup?.name ?? null,
  level: t.classGroup?.level ?? null,
  sectionId: t.section_id,
  sectionName: t.section?.name ?? null,
  subjectId: t.subject_id,
  subject: t.subject?.name ?? null,
  staffId: t.staff_id,
  teacher: t.staff?.full_name ?? null,
  canChange: Boolean(actor) && (actor.manageTests || (actor.staffId && actor.staffId === t.staff_id)),
  ...extra,
});

// The class + section + subject pairs the teacher teaches (office: every pair of the timetable).
const options = async (campusId, actor) => {
  const session = await activeSession(campusId);
  const { map } = await subjectTeachersNow(campusId, { withAppointed: false });
  const [classes, subjects] = await Promise.all([
    ClassGroup.findAll({ where: { campus_id: campusId, session_id: session.ids }, attributes: ['id', 'name', 'level', 'session_id'], include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }] }),
    Subject.findAll({ attributes: ['id', 'name'], raw: true }),
  ]);
  const classOf = new Map(classes.map((c) => [c.id, c]));
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  // two sessions running: class names carry their session ("9th · 2027")
  const live = await teachingClasses(campusId);
  const nameOf = (c) => (sessionsIn(live) > 1 && live.get(c.id) ? `${c.name} · ${live.get(c.id).sessionName}` : c.name);
  const pairs = [];
  for (const [key, staff] of map) {
    const [cg, sec, subj] = key.split('-').map(Number);
    const c = classOf.get(cg);
    if (!c) continue;
    if (!actor.manageTests && !staff.some((s) => s.id === actor.staffId)) continue;
    pairs.push({
      classGroupId: cg, className: nameOf(c), level: c.level, sessionId: c.session_id, sectionId: sec, sectionName: c.sections.find((s) => s.id === sec)?.name ?? '',
      subjectId: subj, subject: subjectName.get(subj) ?? '', teachers: staff.map((s) => ({ id: s.id, name: s.name })),
    });
  }
  pairs.sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.sectionName.localeCompare(b.sectionName) || a.subject.localeCompare(b.subject));
  return { sessionId: session.id, pairs, canManage: actor.manageTests };
};

// Teacher: tests of the sections they teach (every subject, to see clashes) and their own;
// office / readers: every test of the campus.
const listTests = async (campusId, actor, { from, to, classGroupId, sectionId, mine } = {}) => {
  const session = await activeSession(campusId);
  const where = { campus_id: campusId, session_id: session.ids };
  if (from || to) where.test_date = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
  if (classGroupId) where.class_group_id = classGroupId;
  if (sectionId) where.section_id = sectionId;
  if (mine && actor.staffId) where.staff_id = actor.staffId;
  let rows = await ClassTest.findAll({ where, include: INCLUDE, order: [['test_date', 'ASC'], ['start_time', 'ASC'], ['id', 'ASC']] });
  if (!actor.readTests) {
    const { map } = await subjectTeachersNow(campusId, { withAppointed: false });
    const mySections = new Set();
    for (const [key, staff] of map) if (staff.some((s) => s.id === actor.staffId)) mySections.add(key.split('-').slice(0, 2).join('-'));
    rows = rows.filter((t) => t.staff_id === actor.staffId || mySections.has(`${t.class_group_id}-${t.section_id}`));
  }
  const counts = rows.length ? await ClassTestMark.findAll({
    where: { class_test_id: rows.map((t) => t.id) }, attributes: ['class_test_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['class_test_id'], raw: true,
  }) : [];
  const marked = new Map(counts.map((c) => [c.class_test_id, Number(c.n)]));
  return { tests: rows.map((t) => testDto(t, actor, { marked: marked.get(t.id) ?? 0 })), canManage: actor.manageTests };
};

const findTest = async (campusId, id, transaction) => {
  const t = await ClassTest.findOne({ where: { id, campus_id: campusId }, include: INCLUDE, transaction });
  if (!t) throw new ApiError(404, 'Class test not found');
  return t;
};
const assertOwner = (t, actor) => {
  if (actor.manageTests) return;
  if (!actor.staffId || t.staff_id !== actor.staffId) throw new ApiError(403, 'Only the teacher who arranged this test (or the exam office) can change it');
};

// The checks for a new / moved test. Returns the teacher (staff id) of the test.
const check = async (campusId, session, actor, d, selfId = null, transaction = null) => {
  const [cg, section, subject] = await Promise.all([
    ClassGroup.findOne({ where: { id: d.classGroupId, campus_id: campusId, session_id: session.ids }, transaction }),
    Section.findOne({ where: { id: d.sectionId, class_group_id: d.classGroupId }, transaction }),
    Subject.findByPk(d.subjectId, { transaction }),
  ]);
  if (!cg || !section) throw new ApiError(404, 'Class / section not found in the active session');
  if (!subject) throw new ApiError(404, 'Subject not found');
  if (d.date < localToday()) throw new ApiError(422, 'A class test cannot be arranged for a past date');
  const map = await subjectTeachers(campusId, cg.session_id, { withAppointed: false });
  let staffId = actor.staffId;
  if (!actor.manageTests) {
    if (!teaches(map, actor.staffId, d.classGroupId, d.subjectId, d.sectionId)) {
      throw new ApiError(403, 'You can arrange tests only for the classes and subjects you teach (timetable)');
    }
  } else {
    // the office arranges it for the subject's teacher of that section (or none)
    const teachers = map.get(`${d.classGroupId}-${d.sectionId}-${d.subjectId}`) ?? [];
    staffId = d.staffId && teachers.some((t) => t.id === d.staffId) ? d.staffId : (teachers.some((t) => t.id === actor.staffId) ? actor.staffId : teachers[0]?.id ?? null);
  }
  // never on a day the class writes an exam paper
  const paper = await ExamPaper.findOne({
    where: { class_group_id: d.classGroupId, paper_date: d.date },
    include: [{ model: Exam, as: 'exam', attributes: ['id', 'name', 'status'], where: { campus_id: campusId, session_id: cg.session_id } }, { model: Subject, as: 'subject', attributes: ['name'] }],
    transaction,
  });
  if (paper) throw new ApiError(409, `The class writes an exam paper that day (${paper.exam?.name}: ${paper.subject?.name}). Choose another day.`);
  const others = await ClassTest.findAll({
    where: { class_group_id: d.classGroupId, section_id: d.sectionId, test_date: d.date, status: 'scheduled', ...(selfId ? { id: { [Op.ne]: selfId } } : {}) },
    include: [{ model: Subject, as: 'subject', attributes: ['name'] }],
    transaction,
  });
  for (const o of others) {
    const a = d.startTime ? [minutes(d.startTime), minutes(d.startTime) + (Number(d.durationMinutes) || 0)] : null;
    const b = o.start_time ? [minutes(time(o.start_time)), minutes(time(o.start_time)) + (Number(o.duration_minutes) || 0)] : null;
    if (a && b) {
      if (a[0] < Math.max(b[1], b[0] + 1) && b[0] < Math.max(a[1], a[0] + 1)) {
        throw new ApiError(409, `The section already has a ${KIND[o.kind].toLowerCase()} at that time: ${o.subject?.name} at ${clock(time(o.start_time))}`);
      }
    } else if (o.subject_id === d.subjectId) {
      throw new ApiError(409, `The section already has a ${o.subject?.name} ${KIND[o.kind].toLowerCase()} that day`);
    }
  }
  return { staffId, sessionId: cg.session_id, className: cg.name, sectionName: section.name, subjectName: subject.name };
};

const noticeOf = (d, names, cancelled = false) => {
  const what = `${KIND[d.kind]}: ${names.subjectName} (${names.className} ${names.sectionName})`;
  return {
    title: cancelled ? `Cancelled: ${what}` : what,
    body: [
      cancelled ? `The ${KIND[d.kind].toLowerCase()} "${d.title}" is cancelled.` : `${d.title}`,
      `${longDay(d.date)}${d.startTime ? ` at ${clock(d.startTime)}` : ''}${d.durationMinutes ? ` · ${d.durationMinutes} minutes` : ''}${d.totalMarks ? ` · ${d.totalMarks} marks` : ''}`,
      !cancelled && d.topic ? `Topic: ${d.topic}` : null,
      cancelled && d.reason ? `Reason: ${d.reason}` : null,
      `For section ${names.sectionName} only.`,
    ].filter(Boolean).join('\n'),
  };
};

const announce = async (campusId, t, d, names, userId, transaction, cancelled = false) => {
  const text = noticeOf(d, names, cancelled);
  const cleaned = await cleanNotice(campusId, {
    ...text, audience: 'students', classGroupId: d.classGroupId, startsOn: localToday(), endsOn: d.date, important: false, published: true,
  }, { canShare: false });
  if (t.notice_id) {
    const n = await PortalNotice.findByPk(t.notice_id, { transaction });
    if (n) { await n.update({ ...cleaned, updated_by: userId }, { transaction }); return n.id; }
  }
  const n = await PortalNotice.create({ ...cleaned, created_by: userId, updated_by: userId }, { transaction });
  return n.id;
};

const values = (d) => ({
  kind: d.kind === 'quiz' ? 'quiz' : 'test',
  title: String(d.title).trim().slice(0, 150),
  topic: d.topic?.trim() || null,
  test_date: d.date,
  start_time: d.startTime || null,
  duration_minutes: d.durationMinutes || null,
  total_marks: d.totalMarks ?? null,
});

const createTest = async (campusId, actor, d) => {
  const session = await activeSession(campusId);
  return sequelize.transaction(async (transaction) => {
    const names = await check(campusId, session, actor, d, null, transaction);
    const t = await ClassTest.create({
      ...values(d), campus_id: campusId, session_id: names.sessionId, class_group_id: d.classGroupId, section_id: d.sectionId, subject_id: d.subjectId,
      staff_id: names.staffId, status: 'scheduled', created_by: actor.userId, updated_by: actor.userId,
    }, { transaction });
    if (d.tellStudents !== false) await t.update({ notice_id: await announce(campusId, t, d, names, actor.userId, transaction) }, { transaction });
    return testDto(await findTest(campusId, t.id, transaction), actor);
  });
};

const updateTest = async (campusId, actor, id, d) => {
  const session = await activeSession(campusId);
  return sequelize.transaction(async (transaction) => {
    const t = await findTest(campusId, id, transaction);
    assertOwner(t, actor);
    if (t.status === 'cancelled') throw new ApiError(409, 'This test is cancelled');
    if (day(t.test_date) < localToday()) throw new ApiError(409, 'This test day is over: it cannot be changed');
    const merged = {
      classGroupId: t.class_group_id, sectionId: t.section_id, subjectId: t.subject_id, staffId: t.staff_id,
      kind: d.kind ?? t.kind, title: d.title ?? t.title, topic: d.topic !== undefined ? d.topic : t.topic,
      date: d.date ?? day(t.test_date), startTime: d.startTime !== undefined ? d.startTime : time(t.start_time),
      durationMinutes: d.durationMinutes !== undefined ? d.durationMinutes : t.duration_minutes,
      totalMarks: d.totalMarks !== undefined ? d.totalMarks : num(t.total_marks),
    };
    const names = await check(campusId, session, actor, merged, t.id, transaction);
    if (merged.totalMarks !== null && merged.totalMarks !== undefined) {
      const over = await ClassTestMark.findOne({ where: { class_test_id: t.id, marks: { [Op.gt]: merged.totalMarks } }, transaction });
      if (over) throw new ApiError(409, 'Some marks are higher than the new total');
    }
    await t.update({ ...values(merged), staff_id: t.staff_id, updated_by: actor.userId }, { transaction });
    if (t.notice_id || d.tellStudents) await t.update({ notice_id: await announce(campusId, t, merged, names, actor.userId, transaction) }, { transaction });
    return testDto(await findTest(campusId, t.id, transaction), actor);
  });
};

const cancelTest = async (campusId, actor, id, reason) => sequelize.transaction(async (transaction) => {
  const t = await findTest(campusId, id, transaction);
  assertOwner(t, actor);
  if (t.status === 'cancelled') throw new ApiError(409, 'This test is already cancelled');
  if (await ClassTestMark.count({ where: { class_test_id: t.id }, transaction })) throw new ApiError(409, 'Marks are entered for this test: it cannot be cancelled');
  const why = String(reason ?? '').trim().slice(0, 255) || null;
  await t.update({ status: 'cancelled', cancel_reason: why, updated_by: actor.userId }, { transaction });
  if (t.notice_id && day(t.test_date) >= localToday()) {
    const d = { kind: t.kind, title: t.title, date: day(t.test_date), startTime: time(t.start_time), classGroupId: t.class_group_id, reason: why };
    await announce(campusId, t, d, { className: t.classGroup?.name, sectionName: t.section?.name, subjectName: t.subject?.name }, actor.userId, transaction, true);
  }
  return testDto(await findTest(campusId, t.id, transaction), actor);
});

// Delete = only a test with no marks (a mistake); its announcement goes too.
const deleteTest = async (campusId, actor, id) => sequelize.transaction(async (transaction) => {
  const t = await findTest(campusId, id, transaction);
  assertOwner(t, actor);
  if (await ClassTestMark.count({ where: { class_test_id: t.id }, transaction })) throw new ApiError(409, 'Marks are entered for this test: cancel or keep it');
  if (t.notice_id) await PortalNotice.destroy({ where: { id: t.notice_id }, transaction });
  await t.destroy({ transaction });
  return { deleted: 1 };
});

const studentsOf = (t) => Enrollment.findAll({
  where: { campus_id: t.campus_id, session_id: t.session_id, class_group_id: t.class_group_id, section_id: t.section_id, status: 'active' },
  include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] }],
  order: [['class_no', 'ASC']],
});

const getMarks = async (campusId, actor, id) => {
  const t = await findTest(campusId, id);
  if (!actor.readTests) assertOwner(t, actor);
  const [students, marks] = await Promise.all([studentsOf(t), ClassTestMark.findAll({ where: { class_test_id: t.id } })]);
  const markOf = new Map(marks.map((m) => [m.enrollment_id, m]));
  const rows = students.map((e) => {
    const m = markOf.get(e.id);
    return {
      enrollmentId: e.id, classNo: e.class_no,
      student: { id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name, grNo: e.student?.gr_no },
      attendance: m?.attendance ?? null, marks: m ? num(m.marks) : null, remarks: m?.remarks ?? null,
    };
  });
  const values_ = rows.filter((r) => r.attendance === 'present' && r.marks !== null).map((r) => r.marks);
  return {
    test: testDto(t, actor),
    marksOpen: t.status === 'scheduled' && day(t.test_date) <= localToday(),
    rows,
    summary: {
      students: rows.length,
      marked: rows.filter((r) => r.attendance).length,
      absent: rows.filter((r) => r.attendance === 'absent').length,
      average: values_.length ? round2(values_.reduce((a, v) => a + v, 0) / values_.length) : null,
      highest: values_.length ? Math.max(...values_) : null,
    },
  };
};

const saveMarks = async (campusId, actor, id, records) => {
  const t = await findTest(campusId, id);
  assertOwner(t, actor);
  if (t.status === 'cancelled') throw new ApiError(409, 'This test is cancelled');
  if (day(t.test_date) > localToday()) throw new ApiError(409, 'Marks can be entered on the test day or later');
  const total = num(t.total_marks);
  const valid = new Set((await studentsOf(t)).map((e) => e.id));
  await sequelize.transaction(async (transaction) => {
    for (const r of records) {
      if (!valid.has(r.enrollmentId)) throw new ApiError(422, 'A student in the list is not in this section');
      const given = r.marks !== null && r.marks !== undefined && r.marks !== '';
      const attendance = r.attendance ?? (given ? 'present' : null);
      if (!attendance) { await ClassTestMark.destroy({ where: { class_test_id: t.id, enrollment_id: r.enrollmentId }, transaction }); continue; }
      let marks = null;
      if (attendance === 'present' && given) {
        marks = Number(r.marks);
        if (!Number.isFinite(marks) || marks < 0 || (total !== null && marks > total)) throw new ApiError(422, `Marks must be between 0 and ${total ?? 'the total'}`);
      }
      const [row] = await ClassTestMark.findOrCreate({ where: { class_test_id: t.id, enrollment_id: r.enrollmentId }, defaults: { attendance, marks, entered_by: actor.userId }, transaction });
      await row.update({ attendance, marks, remarks: r.remarks?.trim() || null, entered_by: actor.userId }, { transaction });
    }
  });
  return getMarks(campusId, actor, id);
};

// Student: the tests / quizzes of their section (session), with their own marks.
const testsOfEnrollment = async (enrollment) => {
  const rows = await ClassTest.findAll({
    where: { campus_id: enrollment.campus_id, session_id: enrollment.session_id, class_group_id: enrollment.class_group_id, section_id: enrollment.section_id },
    include: INCLUDE,
    order: [['test_date', 'ASC'], ['start_time', 'ASC']],
  });
  const marks = rows.length ? await ClassTestMark.findAll({ where: { class_test_id: rows.map((t) => t.id), enrollment_id: enrollment.id } }) : [];
  const markOf = new Map(marks.map((m) => [m.class_test_id, m]));
  return rows.map((t) => {
    const m = markOf.get(t.id);
    const { canChange: _skip, ...dto } = testDto(t, null);
    return { ...dto, mine: m ? { attendance: m.attendance, marks: num(m.marks), remarks: m.remarks } : null };
  });
};

module.exports = { options, listTests, createTest, updateTest, cancelTest, deleteTest, getMarks, saveMarks, testsOfEnrollment };
