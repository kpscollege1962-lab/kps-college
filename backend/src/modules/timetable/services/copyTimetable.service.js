// The timetable of a new session's classes = a copy of the same classes' timetable in the session
// before (user, 2 Jan 2027: "if students promoted and session changed the timetable should be copied
// too the new session"). Periods, times and breaks belong to the campus, so only the lessons
// (subjects, teachers, label, break side) are copied, from "9th EAGLE" of 2026 to "9th EAGLE" of 2027
// (twinClasses.js). Used by Promotion (by itself) and by the button on the Timetable page.
// Never overwrites: a class that already has a lesson is left as it is. A teacher who left the campus,
// or who would be in two classes at once, is left out of the lesson and listed (`open`).
const { Op } = require('sequelize');
const { sequelize, AcademicSession, ClassGroup, TimetablePeriod, TimetableSlot, StaffPosting, Staff, Subject } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { clashScope } = require('../../../utils/runningClasses');
const { posKey, loadRows, pairRows, twinMap } = require('../utils/twinClasses');
const { roleOf, placesOf, isClash } = require('../utils/teacherClash');

const KEYS = ['label', 'subject_id_1', 'subject_id_2', 'staff_id_1', 'staff_id_2'];
const hasLesson = (s) => KEYS.some((k) => s[k] != null);

// What a copy would fill: { from, to, classes: [{ row, source, slots }] } (classes = the rows of `to`
// without any lesson whose class had lessons in `from`). fromSessionId: none = the latest earlier
// session of the campus that has lessons.
const planCopy = async ({ campusId, toSessionId, fromSessionId = null, transaction }) => {
  const to = await AcademicSession.findByPk(toSessionId, { transaction });
  if (!to) throw new ApiError(404, 'Session not found');
  const nothing = { from: null, to, periods: [], classes: [] };

  const earlier = await AcademicSession.findAll({
    where: fromSessionId ? { id: fromSessionId } : { start_date: { [Op.lt]: to.start_date } },
    order: [['start_date', 'DESC'], ['id', 'DESC']], transaction,
  });
  const groups = await ClassGroup.findAll({
    where: { campus_id: campusId, session_id: [to.id, ...earlier.map((s) => s.id)] }, attributes: ['id', 'session_id'], transaction,
  });
  const idsOf = (sessionId) => groups.filter((g) => g.session_id === sessionId).map((g) => g.id);
  const periods = await TimetablePeriod.findAll({
    where: { campus_id: campusId, temp_id: 0, is_assembly: false }, order: [['period_number', 'ASC']], transaction,
  });
  if (!periods.length || !idsOf(to.id).length) return nothing;
  const slots = await TimetableSlot.findAll({
    where: { temp_id: 0, period_id: periods.map((p) => p.id), class_group_id: groups.map((g) => g.id) }, transaction,
  });
  const lessonsIn = (sessionId) => {
    const ids = new Set(idsOf(sessionId));
    return slots.filter((s) => ids.has(s.class_group_id) && hasLesson(s));
  };
  const from = earlier.find((s) => lessonsIn(s.id).length);
  if (!from) return nothing;

  const filled = new Set(lessonsIn(to.id).map((s) => posKey(s.class_group_id, s.section_id)));
  const fromRows = await loadRows(idsOf(from.id), transaction);
  const pairs = pairRows(fromRows, await loadRows(idsOf(to.id), transaction));
  const classes = [];
  for (const source of fromRows) {
    const row = pairs.get(source.key);
    if (!row || filled.has(row.key)) continue;
    const mine = slots.filter((s) => posKey(s.class_group_id, s.section_id) === source.key);
    if (mine.some(hasLesson)) classes.push({ row, source, slots: mine });
  }
  return { from, to, periods, classes };
};

const nameOf = (s) => (s ? { id: s.id, name: s.name } : null);

// For the Timetable page: is there something to copy? { from, to, classes: n, lessons: n }
const copyPreview = async ({ campusId, sessionId }) => {
  const plan = await planCopy({ campusId, toSessionId: sessionId });
  return {
    from: nameOf(plan.from), to: nameOf(plan.to),
    classes: plan.to.status === 'completed' ? 0 : plan.classes.length,
    lessons: plan.classes.reduce((n, c) => n + c.slots.filter(hasLesson).length, 0),
  };
};

// -> { from, to, classes, lessons, open: [{ className, period, subject, teacher, why }] }
const copyTimetable = async ({ campusId, toSessionId, fromSessionId = null, transaction }) => {
  const { from, to, periods, classes } = await planCopy({ campusId, toSessionId, fromSessionId, transaction });
  const result = { from: nameOf(from), to: nameOf(to), classes: 0, lessons: 0, open: [] };
  if (to.status === 'completed') throw new ApiError(409, `${to.name} is completed: its timetable cannot be changed`);
  if (!classes.length) return result;

  // The teachers: still posted at the campus? allowed in several classes at once?
  const staffIds = [...new Set(classes.flatMap((c) => c.slots.flatMap((s) => [s.staff_id_1, s.staff_id_2])).filter((x) => x != null))];
  const postings = staffIds.length
    ? await StaffPosting.findAll({ where: { staff_id: staffIds, campus_id: campusId }, attributes: ['staff_id', 'is_active', 'allow_concurrent_periods'], transaction })
    : [];
  const posted = new Set(postings.filter((p) => p.is_active).map((p) => p.staff_id));
  const concurrent = new Set(postings.filter((p) => p.allow_concurrent_periods).map((p) => p.staff_id));

  // Every lesson at the same hour: the new session's own and the other running classes'.
  const scope = new Set();
  for (const c of classes) scope.add(c.row.classGroupId);
  for (const id of await clashScope(campusId, classes[0].row.classGroupId, { transaction })) scope.add(id);
  const rows = await loadRows([...scope], transaction);
  const twins = twinMap(rows);
  const placeOf = new Map(rows.map((r) => [r.key, r.place]));
  const state = new Map(periods.map((p) => [p.id, new Map()])); // period -> position -> { content, place }
  const existing = new Map(); // `${period}|${position}` -> row
  for (const s of await TimetableSlot.findAll({ where: { period_id: periods.map((p) => p.id), class_group_id: [...scope] }, transaction })) {
    const key = posKey(s.class_group_id, s.section_id);
    existing.set(`${s.period_id}|${key}`, s);
    state.get(s.period_id).set(key, { content: s, place: placeOf.get(key) });
  }

  const openAt = [];
  for (const { row, slots } of classes) {
    for (const s of slots) {
      const content = Object.fromEntries(KEYS.map((k) => [k, s[k] ?? null]));
      const drop = (staffId, why) => {
        const role = roleOf(content, staffId);
        openAt.push({ row, periodId: s.period_id, staffId, why, subjectId: role === 'alternate' ? s.subject_id_2 : s.subject_id_1, label: s.label });
        if (content.staff_id_1 === staffId) content.staff_id_1 = null;
        if (content.staff_id_2 === staffId) content.staff_id_2 = null;
      };
      const teachers = () => [...new Set([content.staff_id_1, content.staff_id_2].filter((x) => x != null))];
      for (const id of teachers()) if (!posted.has(id)) drop(id, 'not at this campus any more');
      // leaving one teacher out gives the other the whole period: looked at again until all fit
      const here = state.get(s.period_id);
      here.set(row.key, { content, place: row.place });
      for (let busy = true; busy;) {
        busy = false;
        for (const id of teachers()) {
          if (concurrent.has(id)) continue;
          const places = placesOf(here, id, twins);
          if (!isClash(places) || !places.some((p) => p.keys.includes(row.key))) continue;
          drop(id, `already in ${places.find((p) => !p.keys.includes(row.key))?.place ?? 'another class'} then`);
          busy = true;
          break;
        }
      }
      const values = { ...content, break_position: s.break_position ?? null };
      const old = existing.get(`${s.period_id}|${row.key}`);
      // a class without lessons may already have its break side: that one stays
      if (old) await old.update({ ...content, break_position: old.break_position ?? values.break_position }, { transaction });
      else {
        await TimetableSlot.create({
          period_id: s.period_id, temp_id: 0, class_group_id: row.classGroupId, section_id: row.sectionId, ...values,
        }, { transaction });
      }
      if (hasLesson(s)) result.lessons += 1;
    }
    result.classes += 1;
  }

  if (openAt.length) {
    const staff = await Staff.findAll({ where: { id: openAt.map((o) => o.staffId) }, attributes: ['id', 'full_name', 'gender'], transaction });
    const subjects = await Subject.findAll({ where: { id: openAt.map((o) => o.subjectId).filter(Boolean) }, attributes: ['id', 'name'], transaction });
    result.open = openAt.map((o) => ({
      className: o.row.place,
      period: periods.find((p) => p.id === o.periodId)?.period_number ?? null,
      subject: subjects.find((x) => x.id === o.subjectId)?.name ?? o.label ?? null,
      teacher: staff.find((x) => x.id === o.staffId)?.full_name ?? 'A teacher',
      why: o.why,
    }));
  }
  return result;
};

// The button on the Timetable page (manage Timetable).
const copyIntoSession = async ({ campusId, sessionId }) => {
  const result = await sequelize.transaction((transaction) => copyTimetable({ campusId, toSessionId: sessionId, transaction }));
  if (!result.classes) throw new ApiError(409, 'Nothing to copy: every class has lessons already, or there is no earlier timetable');
  return result;
};

module.exports = { copyPreview, copyTimetable, copyIntoSession };
