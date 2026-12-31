const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { listStudentFees, saveStudentFees, studentFeeSummary, studentFeesOf, saveStudentFeesOf } = require('../services/studentFees.service');

const campusOf = (req) => parseInt(req.params.campusId);

module.exports = {
  list: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Student fees', await listStudentFees({ campusId: campusOf(req), ...q })));
  },
  summary: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Student fees summary', await studentFeeSummary({ campusId: campusOf(req), ...q })));
  },
  save: async (req, res) => {
    const d = matchedData(req, { locations: ['body'] });
    // amount: null (back to the class amount) is kept as null, not dropped
    const items = (req.body.items ?? []).map((i, n) => ({ ...d.items[n], amount: i.amount === null ? null : d.items[n].amount }));
    const r = await saveStudentFees({ campusId: campusOf(req), sessionId: d.sessionId, feeHeadId: d.feeHeadId, items, userId: req.user.id, apply: d.apply });
    res.json(ApiResponse.success('Student fees saved', r));
  },
  one: async (req, res) => {
    const d = matchedData(req, { locations: ['query', 'params'] });
    res.json(ApiResponse.success('Student fees', await studentFeesOf({ campusId: campusOf(req), ...d })));
  },
  saveOne: async (req, res) => {
    const d = matchedData(req, { locations: ['body', 'params'] });
    const items = (req.body.items ?? []).map((i, n) => ({ ...d.items[n], amount: i.amount === null ? null : d.items[n].amount }));
    const r = await saveStudentFeesOf({ campusId: campusOf(req), sessionId: d.sessionId, enrollmentId: d.enrollmentId, items, userId: req.user.id, apply: d.apply });
    res.json(ApiResponse.success('Saved', r));
  },
};
