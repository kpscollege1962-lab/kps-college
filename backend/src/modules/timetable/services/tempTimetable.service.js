const { Op } = require('sequelize');
const {
  sequelize, TimetableTemp, TimetableTempDay, TimetablePeriod, TimetablePeriodTiming, TimetableSlot,
  ClassGroup, RotaDay,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');

// Temporary timetables (step 59): a copy of the campus's timetable for one date or a few dates
// (emergency, short day, function...). Its periods / timings / slots live in the normal timetable
// tables with temp_id = its id, so the same editing page works on it. Draft = only the office sees
// it; issued = on its dates teachers and students get it instead of the normal timetable. The
// normal timetable is never changed. A rota cannot be issued on its dates (the teachers are changed
// in the temporary timetable itself).

const MAX_DAYS = 31;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const cleanDates = (dates) => {
  const list = [...new Set((dates ?? []).map((d) => String(d).slice(0, 10)))].filter((d) => DATE_RE.test(d)).sort();
  if (!list.length) throw new ApiError(422, 'Pick at least one date');
  if (list.length > MAX_DAYS) throw new ApiError(422, `At most ${MAX_DAYS} dates`);
  return list;
};

const dto = (temp, { periods = null } = {}) => {
  const days = (temp.days ?? []).map((d) => d.date).sort();
  const today = localToday();
  return {
    id: temp.id,
    campusId: temp.campus_id,
    sessionId: temp.session_id,
    title: temp.title,
    reason: temp.reason,
    status: temp.status,
    dates: days,
    // over = every date is before today (kept as a record)
    state: temp.status === 'draft' ? 'draft' : days.every((d) => d < today) ? 'over' : days.includes(today) ? 'today' : 'upcoming',
    issuedAt: temp.issued_at,
    createdAt: temp.created_at ?? temp.createdAt,
    ...(periods != null ? { periods } : {}),
  };
};

const loadTemp = async (campusId, tempId, transaction) => {
  const temp = await TimetableTemp.findOne({
    where: { id: tempId, campus_id: campusId },
    include: [{ model: TimetableTempDay, as: 'days', attributes: ['date'] }],
    transaction,
  });
  if (!temp) throw new ApiError(404, 'Temporary timetable not found');
  return temp;
};

const listTemps = async ({ campusId, sessionId }) => {
  const temps = await TimetableTemp.findAll({
    where: { campus_id: campusId, ...(sessionId ? { session_id: sessionId } : {}) },
    include: [{ model: TimetableTempDay, as: 'days', attributes: ['date'] }],
    order: [['id', 'DESC']],
  });
  const counts = temps.length
    ? await TimetablePeriod.findAll({
      where: { temp_id: temps.map((t) => t.id), is_assembly: false },
      attributes: ['temp_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
      group: ['temp_id'],
      raw: true,
    })
    : [];
  return temps.map((t) => dto(t, { periods: Number(counts.find((c) => c.temp_id === t.id)?.n ?? 0) }));
};

const getTemp = async ({ campusId, tempId }) => dto(await loadTemp(campusId, tempId));

// The issued temporary timetable of a date at a campus (null when the normal one applies).
const tempOnDate = async ({ campusId, date }) => {
  const day = await TimetableTempDay.findOne({
    where: { campus_id: campusId, date },
    include: [{
      model: TimetableTemp, as: 'temp', required: true, where: { status: 'issued' },
      include: [{ model: TimetableTempDay, as: 'days', attributes: ['date'] }],
    }],
  });
  return day ? dto(day.temp) : null;
};

// Another ISSUED temporary timetable or an issued rota on these dates = 409.
const assertDatesFree = async (campusId, tempId, dates, transaction) => {
  const clash = await TimetableTempDay.findOne({
    where: { campus_id: campusId, date: dates, temp_id: { [Op.ne]: tempId } },
    include: [{ model: TimetableTemp, as: 'temp', required: true, where: { status: 'issued' }, attributes: ['title'] }],
    transaction,
  });
  if (clash) throw new ApiError(409, `${clash.date} already has the temporary timetable "${clash.temp.title}"`);
  const rota = await RotaDay.findOne({ where: { campus_id: campusId, rota_date: dates, status: 'issued' }, transaction });
  if (rota) throw new ApiError(409, `${rota.rota_date} has an issued rota: withdraw it first (the teachers of that day are changed in the temporary timetable)`);
};

const writeDays = async (temp, dates, transaction) => {
  await TimetableTempDay.destroy({ where: { temp_id: temp.id }, transaction });
  await TimetableTempDay.bulkCreate(dates.map((date) => ({ temp_id: temp.id, campus_id: temp.campus_id, date })), { transaction });
};

// Copies the periods, timings and this session's lessons of a timetable (0 = the normal one)
// into the temporary timetable `toId`.
const copyBoard = async ({ campusId, sessionId, fromId, toId }, transaction) => {
  const periods = await TimetablePeriod.findAll({
    where: { campus_id: campusId, temp_id: fromId },
    include: [{ model: TimetablePeriodTiming, as: 'timings' }],
    order: [['period_number', 'ASC']],
    transaction,
  });
  const classIds = (await ClassGroup.findAll({ where: { campus_id: campusId, session_id: sessionId }, attributes: ['id'], transaction }))
    .map((c) => c.id);
  let lessons = 0;
  for (const p of periods) {
    const copy = await TimetablePeriod.create({
      campus_id: campusId, temp_id: toId, period_number: p.period_number, is_assembly: p.is_assembly,
    }, { transaction });
    const timings = ['full_day', 'half_day'].map((config) => {
      const t = p.timings?.find((x) => x.config === config);
      return {
        period_id: copy.id, config,
        start_time: t?.start_time ?? null, end_time: t?.end_time ?? null, break_duration: t?.break_duration ?? null,
      };
    });
    await TimetablePeriodTiming.bulkCreate(timings, { transaction });
    if (!classIds.length) continue;
    const slots = await TimetableSlot.findAll({ where: { period_id: p.id, class_group_id: classIds }, transaction });
    if (slots.length) {
      await TimetableSlot.bulkCreate(slots.map((s) => ({
        period_id: copy.id, temp_id: toId, class_group_id: s.class_group_id, section_id: s.section_id,
        label: s.label, subject_id_1: s.subject_id_1, subject_id_2: s.subject_id_2,
        staff_id_1: s.staff_id_1, staff_id_2: s.staff_id_2, break_position: s.break_position,
      })), { transaction });
      lessons += slots.filter((s) => s.label || s.subject_id_1 || s.staff_id_1 || s.staff_id_2).length;
    }
  }
  return { periods: periods.length, lessons };
};

// New temporary timetable = a copy of the normal timetable (or of another temporary one).
const createTemp = async ({ campusId, sessionId, title, reason, dates, copyFrom = 0, userId }) => {
  const list = cleanDates(dates);
  if (list.some((d) => d < localToday())) throw new ApiError(422, 'Dates must be today or later');
  if (copyFrom) await loadTemp(campusId, copyFrom);
  return sequelize.transaction(async (transaction) => {
    const temp = await TimetableTemp.create({
      campus_id: campusId, session_id: sessionId, title: String(title).trim().slice(0, 120),
      reason: reason ? String(reason).trim().slice(0, 500) || null : null, status: 'draft', created_by: userId,
    }, { transaction });
    await writeDays(temp, list, transaction);
    const copied = await copyBoard({ campusId, sessionId, fromId: copyFrom || 0, toId: temp.id }, transaction);
    const fresh = await loadTemp(campusId, temp.id, transaction);
    return { temp: dto(fresh), copied };
  });
};

const updateTemp = async ({ campusId, tempId, title, reason, dates }) => sequelize.transaction(async (transaction) => {
  const temp = await loadTemp(campusId, tempId, transaction);
  const updates = {};
  if (title !== undefined) {
    const t = String(title).trim().slice(0, 120);
    if (!t) throw new ApiError(422, 'Title is required');
    updates.title = t;
  }
  if (reason !== undefined) updates.reason = reason ? String(reason).trim().slice(0, 500) || null : null;
  if (Object.keys(updates).length) await temp.update(updates, { transaction });
  if (dates !== undefined) {
    const list = cleanDates(dates);
    const today = localToday();
    const old = (temp.days ?? []).map((d) => d.date);
    // A past date can be kept (record) but never added.
    if (list.some((d) => d < today && !old.includes(d))) throw new ApiError(422, 'A past date cannot be added');
    if (temp.status === 'issued') await assertDatesFree(campusId, temp.id, list, transaction);
    await writeDays(temp, list, transaction);
  }
  return dto(await loadTemp(campusId, tempId, transaction));
});

const issueTemp = async ({ campusId, tempId, userId }) => sequelize.transaction(async (transaction) => {
  const temp = await loadTemp(campusId, tempId, transaction);
  const dates = (temp.days ?? []).map((d) => d.date);
  if (!dates.some((d) => d >= localToday())) throw new ApiError(422, 'Every date is over: add today or a later date first');
  const lessons = await TimetableSlot.count({ where: { temp_id: temp.id }, transaction });
  const periods = await TimetablePeriod.count({ where: { temp_id: temp.id, is_assembly: false }, transaction });
  if (!periods) throw new ApiError(422, 'Add at least one period first');
  await assertDatesFree(campusId, temp.id, dates, transaction);
  await temp.update({ status: 'issued', issued_by: userId, issued_at: new Date() }, { transaction });
  return { temp: dto(await loadTemp(campusId, tempId, transaction)), lessons };
});

const withdrawTemp = async ({ campusId, tempId }) => {
  const temp = await loadTemp(campusId, tempId);
  await temp.update({ status: 'draft', issued_by: null, issued_at: null });
  return dto(await loadTemp(campusId, tempId));
};

const deleteTemp = async ({ campusId, tempId }) => sequelize.transaction(async (transaction) => {
  const temp = await loadTemp(campusId, tempId, transaction);
  // Periods take their timings and slots with them (foreign keys ON DELETE CASCADE).
  await TimetablePeriod.destroy({ where: { campus_id: campusId, temp_id: temp.id }, transaction });
  await TimetableSlot.destroy({ where: { temp_id: temp.id }, transaction });
  await temp.destroy({ transaction });
  return { id: tempId };
});

module.exports = { listTemps, getTemp, tempOnDate, createTemp, updateTemp, issueTemp, withdrawTemp, deleteTemp, copyBoard };
