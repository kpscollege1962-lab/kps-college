const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/accountProfiles.service');

module.exports = {
  list: async (req, res) => res.json(ApiResponse.success('Accounts', await s.listAccounts(matchedData(req, { locations: ['query'] })))),
  // /campuses/:campusId/users (Campus Admin): the campus's own accounts only
  listCampus: async (req, res) => res.json(ApiResponse.success('Accounts', await s.listAccounts({
    ...matchedData(req, { locations: ['query'] }), campusId: parseInt(req.params.campusId), campusOnly: true,
  }))),
  setActive: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success(d.isActive ? 'Account switched on' : 'Account switched off', await s.setActive({ userId: d.userId, isActive: d.isActive, actorId: req.user.id })));
  },
};
