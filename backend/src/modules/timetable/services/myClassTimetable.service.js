const { ClassGroup, Section, Campus } = require('../../../models');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');
const { getClassTimetable } = require('./timetable.service');
const { issuedTempOn } = require('../utils/board');
const { localToday } = require('../../rota/utils/localDate');

// A student's own timetable: their class + section only (identity = access control, the class
// comes from the active enrollment). Each period with its times for a full day (Mon-Thu, Sat) and
// a half day (Friday); a period holding the class's break is split into break + lesson, on the
// side the class takes it (break_position before / after).

const toMin = (t) => {
  if (!t) return null;
  const [h, m] = String(t).split(':').map(Number);
  return h * 60 + m;
};
const toTime = (m) => (m == null ? null : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

// { start, end, lessonStart, lessonEnd, breakStart, breakEnd, breakMinutes } for one timing
const windowOf = (timing, breakPosition) => {
  if (!timing?.start_time) return null;
  const start = toMin(timing.start_time);
  const end = toMin(timing.end_time);
  const b = breakPosition && timing.break_duration ? Number(timing.break_duration) : 0;
  const out = { start: toTime(start), end: toTime(end), lessonStart: toTime(start), lessonEnd: toTime(end), breakStart: null, breakEnd: null, breakMinutes: b || null };
  if (b && end != null) {
    if (breakPosition === 'before') { out.breakStart = toTime(start); out.breakEnd = toTime(start + b); out.lessonStart = toTime(start + b); }
    else { out.breakStart = toTime(end - b); out.breakEnd = toTime(end); out.lessonEnd = toTime(end - b); }
  }
  return out;
};

const myClassTimetable = async (userId) => {
  const { enrollment } = await getMyActiveEnrollment(userId);
  const [cls, section, campus] = await Promise.all([
    ClassGroup.findByPk(enrollment.class_group_id, { attributes: ['id', 'name'] }),
    Section.findByPk(enrollment.section_id, { attributes: ['id', 'name'] }),
    Campus.findByPk(enrollment.campus_id, { attributes: ['id', 'name'] }),
  ]);
  // Today's issued temporary timetable (step 59) replaces the normal one for the day.
  const temp = await issuedTempOn(enrollment.campus_id, localToday());
  const periods = await getClassTimetable({
    campusId: enrollment.campus_id, classGroupId: enrollment.class_group_id, sectionId: enrollment.section_id,
    tempId: temp?.id ?? 0,
  });
  const rows = periods.map((p) => {
    const slot = p.slots?.[0] ?? null;
    const timing = (config) => p.timings?.find((t) => t.config === config) ?? null;
    const subjects = [slot?.subject1, slot?.subject2].filter(Boolean).map((s) => s.name);
    const teachers = [slot?.staff1, slot?.staff2].filter(Boolean).map((s) => s.full_name);
    return {
      periodId: p.id,
      periodNumber: p.period_number,
      isAssembly: Boolean(p.is_assembly),
      label: slot?.label ?? null,
      subjects,
      teachers,
      breakPosition: slot?.break_position ?? null,
      fullDay: windowOf(timing('full_day'), slot?.break_position),
      halfDay: windowOf(timing('half_day'), slot?.break_position),
    };
  });
  return {
    campus: { id: campus?.id, name: campus?.name },
    class: { classGroupId: cls?.id, className: cls?.name, sectionId: section?.id, sectionName: section?.name },
    periods: rows,
    temp: temp ? { id: temp.id, title: temp.title, reason: temp.reason, date: localToday() } : null,
  };
};

module.exports = { myClassTimetable };
