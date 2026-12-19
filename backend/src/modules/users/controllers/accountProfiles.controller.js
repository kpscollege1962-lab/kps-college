const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/accountProfiles.service');
const { saveAccountPhoto, removeAccountPhoto } = require('../../../utils/personPhoto');

// the signed-in person: Super Admin may change every account, School Admin all but admin accounts
// on /campuses/:campusId/users the actor acts for that campus (Campus Admin rules in the service)
const actor = (req) => s.actorOf(req.user.id, req.params.campusId ? parseInt(req.params.campusId) : null);

module.exports = {
  list: async (req, res) => res.json(ApiResponse.success('Accounts', await s.listAccounts(matchedData(req, { locations: ['query'] })))),
  // /campuses/:campusId/users (Campus Admin): the campus's own accounts only
  listCampus: async (req, res) => res.json(ApiResponse.success('Accounts', await s.listAccounts({
    ...matchedData(req, { locations: ['query'] }), campusId: parseInt(req.params.campusId), campusOnly: true,
  }))),
  setUsername: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Username changed', await s.setUsername({ userId: d.userId, username: d.username, actor: await actor(req) })));
  },
  resetPassword: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Password changed', await s.resetPassword({ userId: d.userId, mode: d.mode, password: d.password, actor: await actor(req) })));
  },
  roleOptions: async (req, res) => res.json(ApiResponse.success('Role options', await s.roleOptions({ actor: await actor(req) }))),
  addRole: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Role given', await s.addRole({ userId: d.userId, role: d.role, campusId: d.campusId, allCampuses: d.allCampuses, actor: await actor(req) })));
  },
  removeRole: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Role removed', await s.removeRole({ userId: d.userId, assignmentId: d.assignmentId, actor: await actor(req) })));
  },
  removeGlobalRole: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Role removed', await s.removeGlobalRole({ userId: d.userId, assignmentId: d.assignmentId, actor: await actor(req) })));
  },
  create: async (req, res) => {
    const d = matchedData(req, { locations: ['body'] });
    res.status(201).json(ApiResponse.success('Account created', await s.createAccount({ ...d, actor: await actor(req) })));
  },
  savePhoto: async (req, res) => {
    await s.assertMayChange(await actor(req), matchedData(req).userId);
    const user = await saveAccountPhoto(matchedData(req).userId, req.file);
    res.json(ApiResponse.success('Photo saved', { photoUrl: user.profile_photo ?? null }));
  },
  removePhoto: async (req, res) => {
    await s.assertMayChange(await actor(req), matchedData(req).userId);
    await removeAccountPhoto(matchedData(req).userId);
    res.json(ApiResponse.success('Photo removed', { photoUrl: null }));
  },
  setActive: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success(d.isActive ? 'Account switched on' : 'Account switched off', await s.setActive({ userId: d.userId, isActive: d.isActive, actorId: req.user.id, actor: await actor(req) })));
  },
};
