const { Op } = require('sequelize');
const {
  TimetableSlot, TimetablePeriod, TimetablePeriodTiming,
  ClassGroup, Section, Subject,
} = require('../../../models');
const { teachingClasses, sessionsIn } = require('../../../utils/runningClasses');
const ApiError = require('../../../utils/ApiError');
const { getMyStaffRecord } = require('../utils/myStaff');
const { subjectsForTeacher } = require('../utils/slotSubjects');
const { issuedCoverFor, issuedCoveredFrom } = require('../../rota/services/rotaEffects.service');
const { localToday } = require('../../rota/utils/localDate');
const { issuedTempOn } = require('../../timetable/utils/board');

// The teacher's timetable for `date` (default: today): their regular periods, plus the ISSUED
// rota for that day: periods they take for an absent teacher (rotaFor) and their own periods
// someone else takes because they are absent (coveredBy). The regular timetable never changes.
// A date with an ISSUED temporary timetable (step 59) gives that timetable's periods instead (each
// entry carries `temp` {id, title}); a rota is never issued on such a day. useTemp: false = always
// the normal timetable (the form master rule).
const listMyTimetable = async (userId, campusId, { date = localToday(), useTemp = true } = {}) => {
  const staff = await getMyStaffRecord(userId);

  // Every class taught NOW: while two sessions are active (a class held back at promotion) the
  // teacher's classes of both come together, each with its session (runningClasses.js).
  const live = await teachingClasses(campusId);
  if (!live.size) throw new ApiError(404, 'No active academic session is configured');
  const sessionOf = (classGroupId) => live.get(classGroupId) ?? null;
  // two sessions running: every class name carries its session ("9th · 2026")
  const multi = sessionsIn(live) > 1;
  const nameOf = (cg) => (multi && live.get(cg.id) ? `${cg.name} · ${live.get(cg.id).sessionName}` : cg.name);

  const temp = useTemp ? await issuedTempOn(campusId, date) : null;
  const tempId = temp?.id ?? 0;

  const slots = await TimetableSlot.findAll({
    where: { [Op.or]: [{ staff_id_1: staff.id }, { staff_id_2: staff.id }] },
    include: [
      {
        model: TimetablePeriod, as: 'period',
        required: true,
        where: { campus_id: campusId, temp_id: tempId },
        include: [{ model: TimetablePeriodTiming, as: 'timings' }],
      },
      {
        model: ClassGroup, as: 'classGroup',
        required: true,
        where: { campus_id: campusId, id: [...live.keys()] },
        attributes: ['id', 'name', 'level', 'session_id'],
      },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
      { model: Subject, as: 'subject1', attributes: ['id', 'name'] },
      { model: Subject, as: 'subject2', attributes: ['id', 'name'] },
    ],
  });

  const [cover, covered] = temp ? [[], []] : await Promise.all([
    issuedCoverFor({ staffId: staff.id, date, campusId }),
    issuedCoveredFrom({ staffId: staff.id, date, campusId }),
  ]);
  const coveredBy = (slot) => {
    const hit = covered.find(({ entry }) =>
      entry.period_id === slot.period.id && entry.class_group_id === slot.classGroup.id && entry.section_id === slot.section?.id);
    if (!hit) return null;
    return { staffId: hit.entry.substitute_staff_id, staffName: hit.entry.substituteStaff?.full_name ?? null };
  };

  const rotaEntries = cover
    .filter(({ entry }) => live.has(entry.class_group_id) && !entry.period?.is_assembly)
    .map(({ entry, slot, subjects }) => ({
      slotId:       `rota-${entry.id}`,
      periodId:     entry.period.id,
      periodNumber: entry.period.period_number,
      isAssembly:   false,
      classGroupId: entry.classGroup.id,
      className:    nameOf(entry.classGroup),
      level:        entry.classGroup.level,
      sessionId:    sessionOf(entry.class_group_id)?.sessionId ?? null,
      sessionName:  sessionOf(entry.class_group_id)?.sessionName ?? null,
      sectionId:    entry.section?.id ?? null,
      sectionName:  entry.section?.name ?? null,
      subjects,
      label:        slot?.label ?? null,
      timings:      (entry.period.timings ?? []).map((t) => t.toJSON()),
      rotaFor:      { staffId: entry.absent_staff_id, staffName: entry.absentStaff?.full_name ?? null, date },
      coveredBy:    null,
    }));

  return [...slots
    .map((slot) => ({
      slotId:       slot.id,
      periodId:     slot.period.id,
      periodNumber: slot.period.period_number,
      isAssembly:   Boolean(slot.period.is_assembly),
      classGroupId: slot.classGroup.id,
      className:    nameOf(slot.classGroup),
      level:        slot.classGroup.level,
      sessionId:    sessionOf(slot.classGroup.id)?.sessionId ?? null,
      sessionName:  sessionOf(slot.classGroup.id)?.sessionName ?? null,
      sectionId:    slot.section?.id ?? null,
      sectionName:  slot.section?.name ?? null,
      subjects:     subjectsForTeacher(slot, staff.id),
      label:        slot.label ?? null,
      timings:      (slot.period.timings ?? []).map((t) => t.toJSON()),
      rotaFor:      null,
      coveredBy:    coveredBy(slot),
      temp:         temp ? { id: temp.id, title: temp.title } : null,
    })), ...rotaEntries]
    .sort((a, b) =>
      a.periodNumber - b.periodNumber ||
      (a.level ?? 0) - (b.level ?? 0) ||
      String(a.sectionName ?? '').localeCompare(String(b.sectionName ?? ''))
    );
};

module.exports = { listMyTimetable };