const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const svc = require('../services/formClassStudents.service');

const listStudents = async (req, res) => {
  const q = matchedData(req, { locations: ['query'] });
  const students = await svc.listFormClassStudents(req.user.id, q);
  res.json(ApiResponse.success('Class students fetched', { students, editable: svc.EDITABLE }));
};

const updateStudent = async (req, res) => {
  const { studentId, campusId, ...data } = matchedData(req, { locations: ['body', 'params'] });
  const student = await svc.updateFormClassStudent(req.user.id, Number(studentId), campusId, data);
  res.json(ApiResponse.success('Student details saved', student));
};

const savePhoto = async (req, res) => {
  const { studentId, campusId } = matchedData(req, { locations: ['params', 'query'] });
  res.json(ApiResponse.success('Photo saved', await svc.saveFormClassPhoto(req.user.id, studentId, campusId, req.file)));
};

const removePhoto = async (req, res) => {
  const { studentId, campusId } = matchedData(req, { locations: ['params', 'query'] });
  res.json(ApiResponse.success('Photo removed', await svc.removeFormClassPhoto(req.user.id, studentId, campusId)));
};

module.exports = { listStudents, updateStudent, savePhoto, removePhoto };
