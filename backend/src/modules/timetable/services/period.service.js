const { TimetablePeriod, TimetablePeriodTiming } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// ── Shared helper (exported — used by slot.service) ───────────────────────────

const findPeriodOrFail = async ({ periodId, campusId }) => {
  const period = await TimetablePeriod.findOne({ where: { id: periodId, campus_id: campusId } });
  if (!period) throw new ApiError(404, 'Period not found');
  return period;
};

// Assembly has its own period row and is NOT a teaching period: no subject, teacher, label or
// break can be put in it (from the grid, a swap, or the API directly).
const assertTeachingPeriod = (period) => {
  if (period.is_assembly) {
    throw new ApiError(422, 'Assembly is not a teaching period: nothing can be assigned to it');
  }
  return period;
};

// ── Create period ──────────────────────────────────────────────────────────────

// tempId: 0 = the normal timetable, else the temporary timetable the period is added to.
const createPeriod = async ({ campusId, periodNumber, isAssembly = false, tempId = 0 }) => {
  if (isAssembly) {
    const existingAssembly = await TimetablePeriod.findOne({ where: { campus_id: campusId, temp_id: tempId, is_assembly: 1 } });
    if (existingAssembly) throw new ApiError(409, 'This campus already has an assembly');
    periodNumber = 0;
  } else if (!Number.isInteger(periodNumber) || periodNumber < 1) {
    throw new ApiError(422, 'Period number must be 1 or more');
  }

  const existing = await TimetablePeriod.findOne({ where: { campus_id: campusId, temp_id: tempId, period_number: periodNumber } });
  if (existing) throw new ApiError(409, 'Period number already exists for this campus');

  const period = await TimetablePeriod.create({
    campus_id: campusId,
    temp_id: tempId,
    period_number: periodNumber,
    is_assembly: isAssembly ? 1 : 0,
  });

  await TimetablePeriodTiming.bulkCreate([
    { period_id: period.id, config: 'full_day', start_time: null, end_time: null },
    { period_id: period.id, config: 'half_day', start_time: null, end_time: null },
  ]);

  return TimetablePeriod.findByPk(period.id, {
    include: [{ model: TimetablePeriodTiming, as: 'timings' }],
  });
};

const toSeconds = (t) => {
  const [h, m, s = 0] = t.split(':').map(Number);
  return h * 3600 + m * 60 + s;
};

// ── Batch update timings (chain calculation result) ───────────────────────────
const batchUpdateTimings = async ({ campusId, timings }) => {
  const { sequelize } = require('../../../models');
  await sequelize.transaction(async (t) => {
    for (const { periodId, config, startTime, endTime } of timings) {
      await findPeriodOrFail({ periodId, campusId });
      const timing = await TimetablePeriodTiming.findOne({
        where: { period_id: periodId, config },
        transaction: t,
      });
      if (!timing) throw new ApiError(404, `Timing config not found for period ${periodId}`);
      if (startTime && endTime) {
        if (toSeconds(endTime) <= toSeconds(startTime)) {
          throw new ApiError(422, `End time must be after start time for period ${periodId}`);
        }
      }
      await timing.update({ start_time: startTime, end_time: endTime }, { transaction: t });
    }
  });
  const updatedTimings = await TimetablePeriodTiming.findAll({
    where: { period_id: timings.map((t) => t.periodId) },
  });
  return updatedTimings;
};

// Periods, times and break durations are the CAMPUS's (every session uses them); lessons and break
// sides are a class's, so a session's. The page shows one session: what it empties or sets there must
// not touch the other session's classes. -> the class ids of the session (null = no session given).
const classIdsOf = async (campusId, sessionId, transaction) => {
  if (!sessionId) return null;
  const { ClassGroup } = require('../../../models');
  const groups = await ClassGroup.findAll({ where: { campus_id: campusId, session_id: sessionId }, attributes: ['id'], transaction });
  return groups.map((g) => g.id);
};

// ── Update breaks — batch update timing durations + slot break_positions ──────

const updateBreaks = async ({
  campusId,
  periodId,
  fdBreakDuration,
  hdBreakDuration,
  beforeSlots,
  afterSlots,
  sessionId = null,
}) => {
  const { TimetableSlot } = require('../../../models');
  const { sequelize } = require('../../../models');
  const period = assertTeachingPeriod(await findPeriodOrFail({ periodId, campusId }));
  await sequelize.transaction(async (t) => {
    // 1. Update full_day timing break duration
    const fdTiming = await TimetablePeriodTiming.findOne({
      where: { period_id: periodId, config: 'full_day' },
      transaction: t,
    });
    if (!fdTiming) throw new ApiError(404, 'Full day timing config not found');
    if (fdTiming.start_time && fdTiming.end_time && fdBreakDuration != null) {
      const durationMin = Math.round((toSeconds(fdTiming.end_time) - toSeconds(fdTiming.start_time)) / 60);
      if (durationMin > 0 && fdBreakDuration >= durationMin) {
        throw new ApiError(422, 'Full day break duration cannot exceed the period duration');
      }
    }
    await fdTiming.update({ break_duration: fdBreakDuration ?? null }, { transaction: t });
    // 2. Update half_day timing break duration
    const hdTiming = await TimetablePeriodTiming.findOne({
      where: { period_id: periodId, config: 'half_day' },
      transaction: t,
    });
    if (!hdTiming) throw new ApiError(404, 'Half day timing config not found');
    if (hdTiming.start_time && hdTiming.end_time && hdBreakDuration != null) {
      const durationMin = Math.round((toSeconds(hdTiming.end_time) - toSeconds(hdTiming.start_time)) / 60);
      if (durationMin > 0 && hdBreakDuration >= durationMin) {
        throw new ApiError(422, 'Half day break duration cannot exceed the period duration');
      }
    }
    await hdTiming.update({ break_duration: hdBreakDuration ?? null }, { transaction: t });
    // 3. Set break_position = 'before' for beforeSlots
    for (const { classGroupId, sectionId } of (beforeSlots ?? [])) {
      await TimetableSlot.upsert(
        { period_id: periodId, temp_id: period.temp_id, class_group_id: classGroupId, section_id: sectionId, break_position: 'before' },
        { transaction: t }
      );
    }
    // 4. Set break_position = 'after' for afterSlots
    for (const { classGroupId, sectionId } of (afterSlots ?? [])) {
      await TimetableSlot.upsert(
        { period_id: periodId, temp_id: period.temp_id, class_group_id: classGroupId, section_id: sectionId, break_position: 'after' },
        { transaction: t }
      );
    }
    // 5. Clear break_position for the slots of this session in this period NOT in either list
    const assignedPairs = [
      ...(beforeSlots ?? []),
      ...(afterSlots  ?? []),
    ].map(({ classGroupId, sectionId }) => `${classGroupId}-${sectionId}`);
    const own = await classIdsOf(campusId, sessionId, t);
    const allSlots = await TimetableSlot.findAll({ where: { period_id: periodId, ...(own ? { class_group_id: own } : {}) }, transaction: t });
    for (const slot of allSlots) {
      const key = `${slot.class_group_id}-${slot.section_id}`;
      if (!assignedPairs.includes(key) && slot.break_position !== null) {
        await slot.update({ break_position: null }, { transaction: t });
      }
    }
  });
  const { TimetableSlot: Slot } = require('../../../models');
  const { slotIncludes } = require('./slot.service');
  return TimetablePeriod.findByPk(periodId, {
    include: [
      { model: TimetablePeriodTiming, as: 'timings' },
      { model: Slot, as: 'slots', include: slotIncludes },
    ],
  });
};

// ── Delete period ──────────────────────────────────────────────────────────────

// Removes the period with its timings and lessons; the later teaching periods of the same
// timetable move up one (P4 becomes P3...), so the numbers stay 1..N without a gap.
// Answer: { renumbered } = how many periods got a new number.
const deletePeriod = async ({ campusId, periodId }) => {
  const { sequelize } = require('../../../models');
  const { Op } = require('sequelize');
  const period = await findPeriodOrFail({ periodId, campusId });
  return sequelize.transaction(async (t) => {
    const number = period.period_number;
    const wasAssembly = Boolean(period.is_assembly);
    await period.destroy({ transaction: t });
    if (wasAssembly) return { renumbered: 0 };
    const later = await TimetablePeriod.findAll({
      where: { campus_id: campusId, temp_id: period.temp_id, is_assembly: false, period_number: { [Op.gt]: number } },
      order: [['period_number', 'ASC']],
      transaction: t,
    });
    for (const p of later) await p.update({ period_number: p.period_number - 1 }, { transaction: t });
    return { renumbered: later.length };
  });
};

// Empties a column: every lesson of the period (of the session's classes) is removed, the period, its
// times and each class's break side stay. Answer: the period with what is left (break-only rows).
const emptyPeriod = async ({ campusId, periodId, sessionId = null }) => {
  const { sequelize, TimetableSlot } = require('../../../models');
  const { slotIncludes } = require('./slot.service');
  assertTeachingPeriod(await findPeriodOrFail({ periodId, campusId }));
  let removed = 0;
  await sequelize.transaction(async (t) => {
    const own = await classIdsOf(campusId, sessionId, t);
    const slots = await TimetableSlot.findAll({ where: { period_id: periodId, ...(own ? { class_group_id: own } : {}) }, transaction: t });
    for (const slot of slots) {
      const had = slot.label || slot.subject_id_1 || slot.subject_id_2 || slot.staff_id_1 || slot.staff_id_2;
      if (had) removed += 1;
      if (slot.break_position) {
        await slot.update({ label: null, subject_id_1: null, subject_id_2: null, staff_id_1: null, staff_id_2: null }, { transaction: t });
      } else {
        await slot.destroy({ transaction: t });
      }
    }
  });
  const period = await TimetablePeriod.findByPk(periodId, {
    include: [
      { model: TimetablePeriodTiming, as: 'timings' },
      { model: TimetableSlot, as: 'slots', include: slotIncludes },
    ],
  });
  return { period, removed };
};

module.exports = { findPeriodOrFail, assertTeachingPeriod, createPeriod, batchUpdateTimings, updateBreaks, deletePeriod, emptyPeriod };
