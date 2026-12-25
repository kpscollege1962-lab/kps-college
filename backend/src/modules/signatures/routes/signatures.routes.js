const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const v = require('../validators/signatures.validator');
const ctrl = require('../controllers/signatures.controller');

// /signatures/me: the signed-in signer's own signature (Settings → My signature)
const meRouter = Router();
meRouter.get('/', authenticate, ctrl.getMine);
meRouter.put('/', authenticate, v.saveMineRules, validate, ctrl.saveMine);
meRouter.delete('/', authenticate, ctrl.removeMine);
// the school stamp of a campus where the account is the Principal
meRouter.put('/stamps/:campusId', authenticate, v.saveStampRules, validate, ctrl.saveStamp);
meRouter.delete('/stamps/:campusId', authenticate, v.stampRules, validate, ctrl.removeStamp);

// /campuses/:campusId/signatures: signing DMCs (per class) and certificates (per issue).
// Who signs is decided by the ROLE at the campus (Principal / Exam Controller) in the service.
const campusRouter = Router({ mergeParams: true });
campusRouter.get('/dmc', authenticate, loadAbility, v.dmcStateRules, validate, requirePermission('read', 'ExamResults'), ctrl.dmcState);
campusRouter.post('/dmc', authenticate, loadAbility, v.dmcSignRules, validate, requirePermission('read', 'ExamResults'), ctrl.signDmc);
campusRouter.get('/certificates/:issueId', authenticate, loadAbility, v.issueStateRules, validate, requirePermission('read', 'CardIssue'), ctrl.issueState);
campusRouter.post('/certificates/:issueId', authenticate, loadAbility, v.issueSignRules, validate, requirePermission('read', 'CardIssue'), ctrl.signIssue);
campusRouter.post('/:signatureId/withdraw', authenticate, loadAbility, v.withdrawRules, validate, ctrl.withdraw);

module.exports = { meRouter, campusRouter };
