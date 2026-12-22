const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const svc = require('../services/subjectPapers.service');

// POST /campuses/:campusId/subject-papers/exam-subjects {name, parentId?}: a new exam-only subject
// typed on the date sheet ("Paper of" a taught subject = its teacher enters the marks)
const addExamSubject = async (req, res) => {
  const { name, parentId } = matchedData(req, { locations: ['body'] });
  const data = await svc.addExamSubject(name, parentId ?? null);
  res.status(data.created ? 201 : 200).json(ApiResponse.success(data.created ? 'Exam subject added' : 'Exam subject found', data));
};

module.exports = { addExamSubject };
