const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const svc = require('../services/tempTimetable.service');
const { saveTimetablePrint } = require('../../campus-branding/services/campusBranding.service');

const ids = (req) => {
  const { campusId, tempId } = matchedData(req, { locations: ['params'] });
  return { campusId: parseInt(campusId, 10), tempId: tempId ? parseInt(tempId, 10) : undefined };
};

const list = async (req, res) => {
  const { sessionId } = matchedData(req, { locations: ['query'] });
  const temps = await svc.listTemps({ campusId: ids(req).campusId, sessionId: sessionId ? parseInt(sessionId, 10) : null });
  res.json(ApiResponse.success('Temporary timetables', { temps }));
};

const onDate = async (req, res) => {
  const { date } = matchedData(req, { locations: ['query'] });
  const temp = await svc.tempOnDate({ campusId: ids(req).campusId, date: String(date).slice(0, 10) });
  res.json(ApiResponse.success('Temporary timetable of the day', { temp }));
};

// A draft is seen only by whoever can manage the timetable; an issued one by every staff reader.
const get = async (req, res) => {
  const temp = await svc.getTemp(ids(req));
  if (temp.status !== 'issued' && !req.ability?.can('manage', 'Timetable')) {
    throw new ApiError(403, 'This temporary timetable is not issued yet');
  }
  res.json(ApiResponse.success('Temporary timetable', { temp }));
};

const create = async (req, res) => {
  const { sessionId, title, reason, dates, copyFrom } = req.body;
  const result = await svc.createTemp({
    campusId: ids(req).campusId, sessionId: parseInt(sessionId, 10), title, reason, dates,
    copyFrom: copyFrom ? parseInt(copyFrom, 10) : 0, userId: req.user.id,
  });
  res.status(201).json(ApiResponse.success('Temporary timetable made', result));
};

const update = async (req, res) => {
  const { title, reason, dates } = req.body;
  res.json(ApiResponse.success('Temporary timetable saved', { temp: await svc.updateTemp({ ...ids(req), title, reason, dates }) }));
};

const issue = async (req, res) => {
  res.json(ApiResponse.success('Temporary timetable issued', await svc.issueTemp({ ...ids(req), userId: req.user.id })));
};

const withdraw = async (req, res) => {
  res.json(ApiResponse.success('Temporary timetable back to draft', { temp: await svc.withdrawTemp(ids(req)) }));
};

const remove = async (req, res) => {
  res.json(ApiResponse.success('Temporary timetable deleted', await svc.deleteTemp(ids(req))));
};

// PUT /campuses/:campusId/timetable/print-settings
const savePrintSettings = async (req, res) => {
  const { effectiveFrom, signers, reports } = req.body;
  const branding = await saveTimetablePrint(ids(req).campusId, { effectiveFrom, signers, reports });
  res.json(ApiResponse.success('Print settings saved', { branding }));
};

module.exports = { list, onDate, get, create, update, issue, withdraw, remove, savePrintSettings };
