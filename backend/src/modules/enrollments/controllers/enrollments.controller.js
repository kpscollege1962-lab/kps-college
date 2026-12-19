const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { listEnrollments, getEnrollmentById, createEnrollment, deleteEnrollment, searchEligibleStudents, recordsOf, setEnrollmentStatus, changeEnrollmentClass } = require('../services/enrollments.service');

// ── GET /enrollments ───────────────────────────────────────────────────────────

const listCtrl = async (req, res) => {
  const { campusId, sessionId, classGroupId, sectionId, status, search, page, limit } = matchedData(req, { locations: ['query'] });
  const result = await listEnrollments({
    campusId,
    sessionId,
    classGroupId,
    sectionId,
    status,
    search,
    page:  page  ? parseInt(page)  : 1,
    limit: limit ? parseInt(limit) : 20,
  });
  res.json(ApiResponse.success('Enrollments fetched', result));
};

// ── GET /enrollments/:enrollmentId ─────────────────────────────────────────────

const getOneCtrl = async (req, res) => {
  const { enrollmentId } = matchedData(req, { locations: ['params'] });
  const enrollment = await getEnrollmentById(parseInt(enrollmentId));
  res.json(ApiResponse.success('Enrollment fetched', { enrollment }));
};

// ── POST /enrollments ──────────────────────────────────────────────────────────

const createCtrl = async (req, res) => {
  const data = matchedData(req, { locations: ['body'] });
  const enrollment = await createEnrollment(data);
  res.status(201).json(ApiResponse.success('Enrollment created', { enrollment }));
};

// ── DELETE /enrollments/:enrollmentId ──────────────────────────────────────────

const deleteCtrl = async (req, res) => {
  const { enrollmentId } = matchedData(req, { locations: ['params'] });
  await deleteEnrollment(parseInt(enrollmentId));
  res.json(ApiResponse.success('Enrollment deleted'));
};

// ── GET /enrollments/eligible-students ────────────────────────────────────────

const searchEligibleStudentsCtrl = async (req, res) => {
  const { sessionId, q } = matchedData(req, { locations: ['query'] });
  const students = await searchEligibleStudents({ sessionId, q });
  res.json(ApiResponse.success('Eligible students fetched', { students }));
};

// ── GET /enrollments/:enrollmentId/records ─────────────────────────────────────

const recordsCtrl = async (req, res) => {
  const { enrollmentId } = matchedData(req, { locations: ['params'] });
  res.json(ApiResponse.success('Enrollment records', await recordsOf(parseInt(enrollmentId))));
};

// ── PATCH /enrollments/:enrollmentId/status ────────────────────────────────────

const statusCtrl = async (req, res) => {
  const { enrollmentId, status, date, reason } = matchedData(req, { locations: ['params', 'body'] });
  const enrollment = await setEnrollmentStatus(parseInt(enrollmentId), { status, date, reason }, req.user.id);
  res.json(ApiResponse.success(status === 'active' ? 'Enrollment is active again' : 'Enrollment marked', { enrollment }));
};

// ── PATCH /enrollments/:enrollmentId/class ─────────────────────────────────────

const classCtrl = async (req, res) => {
  const { enrollmentId, classGroupId, sectionId } = matchedData(req, { locations: ['params', 'body'] });
  const enrollment = await changeEnrollmentClass(parseInt(enrollmentId), { classGroupId, sectionId });
  res.json(ApiResponse.success('Class changed', { enrollment }));
};

module.exports = { records: recordsCtrl, setStatus: statusCtrl, changeClass: classCtrl, list: listCtrl, getOne: getOneCtrl, create: createCtrl, delete: deleteCtrl, searchEligibleStudents: searchEligibleStudentsCtrl };
