const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const svc = require('../services/subjectPapers.service');

const campusOf = (req) => Number(req.params.campusId);

// GET /campuses/:campusId/subject-papers?sessionId
const overview = async (req, res) => {
  const { sessionId } = matchedData(req, { locations: ['query'] });
  const data = await svc.overview(campusOf(req), sessionId);
  res.json(ApiResponse.success('Subject papers', {
    ...data,
    canEditPapers: req.ability.can('update', 'Subject') || req.ability.can('update', 'Exam'),
    canAppoint: req.ability.can('update', 'Exam'),
  }));
};

// PUT /campuses/:campusId/subject-papers/:subjectId/levels/:level {names}
const savePapers = async (req, res) => {
  const { subjectId, level, names } = matchedData(req, { locations: ['params', 'body'] });
  const data = await svc.savePapers(subjectId, level, names, req.user.id);
  res.json(ApiResponse.success('Papers saved', data));
};

// PUT /campuses/:campusId/subject-papers/appointments {sessionId, items}
const saveAppointments = async (req, res) => {
  const { sessionId, items } = matchedData(req, { locations: ['body'] });
  const data = await svc.saveAppointments(campusOf(req), sessionId, items, req.user.id);
  res.json(ApiResponse.success('Saved', data));
};

module.exports = { overview, savePapers, saveAppointments };
