const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { getCampusTimetable, getClassTimetable, getTimetableStaff } = require('../services/timetable.service');
const copySvc = require('../services/copyTimetable.service');

// ── GET /campuses/:campusId/timetable ──────────────────────────────────────────

const getCampusTimetableCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { sessionId } = matchedData(req, { locations: ['query'] });
  const { periods, rows, others } = await getCampusTimetable({
    campusId:  parseInt(campusId),
    sessionId: parseInt(sessionId),
    tempId:    req.tempId ?? 0,
  });
  res.json(ApiResponse.success('Timetable fetched', { periods, rows, others }));
};

// ── GET /campuses/:campusId/timetable/class ────────────────────────────────────

const getClassTimetableCtrl = async (req, res) => {
  const { campusId, classGroupId, sectionId } = matchedData(req, { locations: ['params', 'query'] });
  const periods = await getClassTimetable({
    campusId:     parseInt(campusId),
    classGroupId: parseInt(classGroupId),
    sectionId:    parseInt(sectionId),
    tempId:       req.tempId ?? 0,
  });
  res.json(ApiResponse.success('Class timetable fetched', { periods }));
};

// ── GET /campuses/:campusId/timetable/staff ────────────────────────────────────

const getTimetableStaffCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const staff = await getTimetableStaff({ campusId: parseInt(campusId) });
  res.json(ApiResponse.success('Staff fetched', { staff }));
};

// ── GET / POST /campuses/:campusId/timetable/copy ──────────────────────────────

const copyPreviewCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { sessionId } = matchedData(req, { locations: ['query'] });
  const data = await copySvc.copyPreview({ campusId: parseInt(campusId), sessionId: parseInt(sessionId) });
  res.json(ApiResponse.success('Timetable copy', data));
};

const copyIntoSessionCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { sessionId } = matchedData(req, { locations: ['body'] });
  const data = await copySvc.copyIntoSession({ campusId: parseInt(campusId), sessionId: parseInt(sessionId) });
  res.json(ApiResponse.success('Timetable copied', data));
};

module.exports = {
  copyPreview:         copyPreviewCtrl,
  copyIntoSession:     copyIntoSessionCtrl,
  getCampusTimetable:  getCampusTimetableCtrl,
  getClassTimetable:   getClassTimetableCtrl,
  getTimetableStaff:   getTimetableStaffCtrl,
};
