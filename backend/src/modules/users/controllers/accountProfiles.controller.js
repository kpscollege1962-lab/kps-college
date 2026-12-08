const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/accountProfiles.service');
const { saveAccountPhoto, removeAccountPhoto } = require('../../../utils/personPhoto');

module.exports = {
  list: async (req, res) => res.json(ApiResponse.success('Accounts', await s.listAccounts(matchedData(req, { locations: ['query'] })))),
  // /campuses/:campusId/users (Campus Admin): the campus's own accounts only
  listCampus: async (req, res) => res.json(ApiResponse.success('Accounts', await s.listAccounts({
    ...matchedData(req, { locations: ['query'] }), campusId: parseInt(req.params.campusId), campusOnly: true,
  }))),
  setUsername: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Username changed', await s.setUsername({ userId: d.userId, username: d.username })));
  },
  resetPassword: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Password changed', await s.resetPassword({ userId: d.userId, mode: d.mode, password: d.password })));
  },
  roleOptions: async (_req, res) => res.json(ApiResponse.success('Role options', await s.roleOptions())),
  addRole: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Role given', await s.addRole({ userId: d.userId, role: d.role, campusId: d.campusId, allCampuses: d.allCampuses })));
  },
  removeRole: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Role removed', await s.removeRole({ userId: d.userId, assignmentId: d.assignmentId })));
  },
  savePhoto: async (req, res) => {
    const user = await saveAccountPhoto(matchedData(req).userId, req.file);
    res.json(ApiResponse.success('Photo saved', { photoUrl: user.profile_photo ?? null }));
  },
  removePhoto: async (req, res) => {
    await removeAccountPhoto(matchedData(req).userId);
    res.json(ApiResponse.success('Photo removed', { photoUrl: null }));
  },
  setActive: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success(d.isActive ? 'Account switched on' : 'Account switched off', await s.setActive({ userId: d.userId, isActive: d.isActive, actorId: req.user.id })));
  },
};
