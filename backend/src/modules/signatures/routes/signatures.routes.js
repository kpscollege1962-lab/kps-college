const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const v = require('../validators/signatures.validator');
const ctrl = require('../controllers/signatures.controller');

// /signatures/me: the signed-in person's own signature (Settings → My signature) and what waits
// for their signature / approval (pop-up + Home)
const meRouter = Router();
meRouter.get('/', authenticate, ctrl.getMine);
meRouter.put('/', authenticate, v.saveMineRules, validate, ctrl.saveMine);
meRouter.delete('/', authenticate, ctrl.removeMine);
meRouter.get('/waiting', authenticate, ctrl.waiting);

// /signatures/users/:userId: the Super Admin keeps the signature of any account (checked in the service)
const usersRouter = Router();
usersRouter.get('/:userId', authenticate, v.userRules, validate, ctrl.getUser);
usersRouter.put('/:userId', authenticate, v.saveUserRules, validate, ctrl.saveUser);
usersRouter.delete('/:userId', authenticate, v.userRules, validate, ctrl.removeUser);

// /campuses/:campusId/signatures: signing DMCs (form master per section + Controller per class,
// Issue -> approval) and certificates (Principal). Who may do what is decided by the ROLE at the
// campus (and the Super Admin) in the service.
const campusRouter = Router({ mergeParams: true });
campusRouter.get('/options', authenticate, ctrl.options);
campusRouter.get('/dmc', authenticate, loadAbility, v.dmcStateRules, validate, ctrl.dmcState);
campusRouter.post('/dmc', authenticate, v.dmcSignRules, validate, ctrl.signDmc);
campusRouter.post('/dmc/issue', authenticate, v.dmcIssueRules, validate, ctrl.issueDmc);
campusRouter.post('/dmc/decide', authenticate, v.dmcDecideRules, validate, ctrl.decideDmc);
campusRouter.post('/dmc/withdraw-issue', authenticate, v.dmcWithdrawRules, validate, ctrl.withdrawDmcIssue);
campusRouter.get('/certificates/:issueId', authenticate, loadAbility, v.issueStateRules, validate, requirePermission('read', 'CardIssue'), ctrl.issueState);
campusRouter.post('/certificates/:issueId', authenticate, loadAbility, v.issueSignRules, validate, requirePermission('read', 'CardIssue'), ctrl.signIssue);
// the campus's school stamp: Super Admin only (update Campus), Settings → Campus settings
campusRouter.get('/stamp', authenticate, loadAbility, requirePermission('update', 'Campus'), ctrl.getStamp);
campusRouter.put('/stamp', authenticate, loadAbility, v.saveStampRules, validate, requirePermission('update', 'Campus'), ctrl.saveStamp);
campusRouter.delete('/stamp', authenticate, loadAbility, requirePermission('update', 'Campus'), ctrl.removeStamp);
campusRouter.post('/:signatureId/withdraw', authenticate, v.withdrawRules, validate, ctrl.withdraw);

module.exports = { meRouter, usersRouter, campusRouter };
