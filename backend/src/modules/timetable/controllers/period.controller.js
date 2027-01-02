const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { createPeriod, batchUpdateTimings, updateBreaks, deletePeriod, emptyPeriod } = require('../services/period.service');

// ── POST /campuses/:campusId/timetable/periods ─────────────────────────────────

const createPeriodCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { periodNumber, isAssembly } = req.body;
  const period = await createPeriod({
    campusId: parseInt(campusId),
    periodNumber: periodNumber !== undefined && periodNumber !== null ? parseInt(periodNumber) : undefined,
    isAssembly: isAssembly === true || isAssembly === 'true',
    tempId: req.tempId ?? 0,
  });
  res.status(201).json(ApiResponse.success('Period created', { period }));
};

// ── PATCH /campuses/:campusId/timetable/timings/batch ─────────────────────────

const batchUpdateTimingsCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { timings } = req.body;
  const updatedTimings = await batchUpdateTimings({
    campusId: parseInt(campusId),
    timings,
  });
  res.json(ApiResponse.success('Timings updated', { timings: updatedTimings }));
};

// ── PATCH /campuses/:campusId/timetable/periods/:periodId/breaks ───────────────

const updateBreaksCtrl = async (req, res) => {
  const { campusId, periodId } = matchedData(req, { locations: ['params'] });
  const { fdBreakDuration, hdBreakDuration, beforeSlots, afterSlots, sessionId } = req.body;
  const period = await updateBreaks({
    campusId:        parseInt(campusId),
    periodId:        parseInt(periodId),
    fdBreakDuration: fdBreakDuration ?? null,
    hdBreakDuration: hdBreakDuration ?? null,
    beforeSlots:     beforeSlots ?? [],
    afterSlots:      afterSlots ?? [],
    sessionId:       sessionId ? parseInt(sessionId) : null,
  });
  res.json(ApiResponse.success('Breaks updated', { period }));
};

// ── DELETE /campuses/:campusId/timetable/periods/:periodId ─────────────────────

const deletePeriodCtrl = async (req, res) => {
  const { campusId, periodId } = matchedData(req, { locations: ['params'] });
  const result = await deletePeriod({ campusId: parseInt(campusId), periodId: parseInt(periodId) });
  res.json(ApiResponse.success('Period deleted successfully', result));
};

// ── POST /campuses/:campusId/timetable/periods/:periodId/empty ─────────────────

const emptyPeriodCtrl = async (req, res) => {
  const { campusId, periodId } = matchedData(req, { locations: ['params'] });
  const { sessionId } = req.body ?? {};
  const result = await emptyPeriod({ campusId: parseInt(campusId), periodId: parseInt(periodId), sessionId: sessionId ? parseInt(sessionId) : null });
  res.json(ApiResponse.success('Period emptied', result));
};

module.exports = {
  createPeriod:       createPeriodCtrl,
  batchUpdateTimings: batchUpdateTimingsCtrl,
  updateBreaks:       updateBreaksCtrl,
  deletePeriod:       deletePeriodCtrl,
  emptyPeriod:        emptyPeriodCtrl,
};
