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

module.exports = { listStudents, updateStudent };
