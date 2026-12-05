const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { savePersonPhoto, removePersonPhoto } = require('../../../utils/personPhoto');
const { listStudents, getStudentById, createStudent, updateStudent } = require('../services/students.service');

// ── GET /students ──────────────────────────────────────────────────────────────

const listCtrl = async (req, res) => {
  const { search, registerLevel, page, limit, view, academicLevel, sessionId, campusId, classGroupId, sectionId } = matchedData(req, { locations: ['query'] });

  const result = await listStudents({
    view: view ?? 'register',
    search,
    registerLevel,
    academicLevel, sessionId, campusId, classGroupId, sectionId,
    page:  page  ? parseInt(page)  : 1,
    limit: limit ? parseInt(limit) : 20,
  });
  res.json(ApiResponse.success('Students fetched', result));
};

// ── GET /students/:studentId ───────────────────────────────────────────────────

const getOneCtrl = async (req, res) => {
  const { studentId } = matchedData(req, { locations: ['params'] });
  const student = await getStudentById(parseInt(studentId));
  res.json(ApiResponse.success('Student fetched', { student }));
};

// ── POST /students ─────────────────────────────────────────────────────────────

const createCtrl = async (req, res) => {
  const data = matchedData(req, { locations: ['body'] });
  const student = await createStudent(data);
  res.status(201).json(ApiResponse.success('Student created', { student }));
};

// ── PATCH /students/:studentId ─────────────────────────────────────────────────

const updateCtrl = async (req, res) => {
  const { studentId, ...data } = matchedData(req, { locations: ['body', 'params'] });
  const student = await updateStudent(parseInt(studentId), data);
  res.json(ApiResponse.success('Student updated', { student }));
};

// ── POST / DELETE /students/:studentId/photo ───────────────────────────────────

const savePhotoCtrl = async (req, res) => {
  const { studentId } = matchedData(req, { locations: ['params'] });
  const student = await getStudentById(parseInt(studentId));
  await savePersonPhoto(student, req.file, 'students');
  res.json(ApiResponse.success('Photo saved', { photoUrl: student.photo_url }));
};

const removePhotoCtrl = async (req, res) => {
  const { studentId } = matchedData(req, { locations: ['params'] });
  const student = await getStudentById(parseInt(studentId));
  await removePersonPhoto(student);
  res.json(ApiResponse.success('Photo removed', { photoUrl: null }));
};

module.exports = {
  list: listCtrl, getOne: getOneCtrl, create: createCtrl, update: updateCtrl,
  savePhoto: savePhotoCtrl, removePhoto: removePhotoCtrl,
};
