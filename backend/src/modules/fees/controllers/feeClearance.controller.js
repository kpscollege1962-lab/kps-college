const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const svc = require('../services/feeClearance.service');

const campusOf = (req) => parseInt(req.params.campusId);

module.exports = {
  list: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Fee clearances', await svc.listClearances({ campusId: campusOf(req), ...q })));
  },
  leavers: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Students who left', await svc.leaversReport({ campusId: campusOf(req), ...q })));
  },
  status: async (req, res) => {
    const { studentId } = matchedData(req, { locations: ['params'] });
    res.json(ApiResponse.success('Fee clearance', await svc.clearanceStatus({ campusId: campusOf(req), studentId })));
  },
  close: async (req, res) => {
    const { studentId, note } = matchedData(req);
    res.json(ApiResponse.success('Fee account closed', await svc.closeAccount({ campusId: campusOf(req), studentId, note, userId: req.user.id })));
  },
  reopen: async (req, res) => {
    const { clearanceId, reason } = matchedData(req);
    res.json(ApiResponse.success('Fee account reopened', await svc.reopenAccount({ campusId: campusOf(req), clearanceId, reason, userId: req.user.id })));
  },
};
