const { Op } = require('sequelize');
const { Staff, TimetableSlot, ClassGroup, Section, Subject } = require('../../../models');
const { teachingClasses, sessionsIn } = require('../../../utils/runningClasses');
const ApiError = require('../../../utils/ApiError');
const { issuedCoverFor } = require('../../rota/services/rotaEffects.service');
const { localToday } = require('../../rota/utils/localDate');

const getMyStaffRecord = async (userId) => {
  const staff = await Staff.findOne({ where: { user_id: userId } });
  if (!staff) throw new ApiError(403, 'No staff record is linked to this account');
  return staff;
};

// ── List distinct classes/sections this teacher teaches, derived from the ─────
// timetable. Each class now carries its subjects as {id, name} pairs (not just
// names), so the frontend can use them directly for subject-scoped actions
// like posting homework, without a second lookup.
const listMyTeachingClasses = async (userId, campusId) => {
  const staff = await getMyStaffRecord(userId);

  // Every class taught now, of every active session (runningClasses.js); each carries its session.
  const live = await teachingClasses(campusId);
  if (!live.size) throw new ApiError(404, 'No active academic session is configured');
  // two sessions running: every class name carries its session ("9th · 2026")
  const multi = sessionsIn(live) > 1;
  const nameOf = (cg) => (multi && live.get(cg.id) ? `${cg.name} · ${live.get(cg.id).sessionName}` : cg.name);

  const slots = await TimetableSlot.findAll({
    where: {
      temp_id: 0, // the normal timetable
      [Op.or]: [{ staff_id_1: staff.id }, { staff_id_2: staff.id }],
    },
    include: [
      {
        model: ClassGroup,
        as: 'classGroup',
        where: { campus_id: campusId, id: [...live.keys()] },
        attributes: ['id', 'name', 'level', 'academic_level'],
      },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
      { model: Subject, as: 'subject1', attributes: ['id', 'name'] },
      { model: Subject, as: 'subject2', attributes: ['id', 'name'] },
    ],
  });

  const byKey = new Map();
  for (const slot of slots) {
    const key = `${slot.classGroup.id}-${slot.section.id}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        classGroupId: slot.classGroup.id,
        className: nameOf(slot.classGroup),
        level: slot.classGroup.level,
        academicLevel: slot.classGroup.academic_level,
        sectionId: slot.section.id,
        sectionName: slot.section.name,
        subjectsById: new Map(), // id -> name, dedupes correctly unlike a Set of names
      });
    }
    const entry = byKey.get(key);
    if (slot.staff_id_1 === staff.id && slot.subject1) entry.subjectsById.set(slot.subject1.id, slot.subject1.name);
    if (slot.staff_id_2 === staff.id && slot.subject2) entry.subjectsById.set(slot.subject2.id, slot.subject2.name);
  }

  // Today's issued rota: classes this teacher takes for an absent teacher (for today only).
  for (const { entry, subjects } of await issuedCoverFor({ staffId: staff.id, date: localToday(), campusId })) {
    if (!live.has(entry.class_group_id)) continue;
    const key = `${entry.class_group_id}-${entry.section_id}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        classGroupId: entry.class_group_id,
        className: nameOf(entry.classGroup),
        level: entry.classGroup.level,
        academicLevel: entry.classGroup.academic_level,
        sectionId: entry.section_id,
        sectionName: entry.section?.name ?? null,
        subjectsById: new Map(),
        rotaToday: true,
      });
    }
    for (const s of subjects) byKey.get(key).subjectsById.set(s.id, s.name);
  }

  return [...byKey.values()]
    .map((entry) => ({
      classGroupId: entry.classGroupId,
      className: entry.className,
      level: entry.level,
      academicLevel: entry.academicLevel,
      sectionId: entry.sectionId,
      sectionName: entry.sectionName,
      sessionId: live.get(entry.classGroupId)?.sessionId ?? null,
      sessionName: live.get(entry.classGroupId)?.sessionName ?? null,
      rotaToday: Boolean(entry.rotaToday),
      subjects: [...entry.subjectsById.entries()]
        .map(([id, name]) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || (a.sectionName ?? '').localeCompare(b.sectionName ?? ''));
};

module.exports = { getMyStaffRecord, listMyTeachingClasses };