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

// /campuses/:campusId/signatures: Manual / Digital signing per kind of document (step 66), what a
// class's DMCs print, the school stamp. Who reads a class's DMC lines is checked in the service.
const campusRouter = Router({ mergeParams: true });
campusRouter.get('/modes', authenticate, loadAbility, requirePermission('read', 'CampusSettings'), ctrl.modes);
campusRouter.put('/modes', authenticate, loadAbility, v.saveModesRules, validate, requirePermission('update', 'CampusSettings'), ctrl.saveModes);
// the signatures of the exam office / fee papers (built-in layouts, duty sheet): any signed-in user
// (students print their own admit card and challan, which carry them anyway)
campusRouter.get('/print', authenticate, v.printRules, validate, ctrl.print);
campusRouter.get('/dmc', authenticate, loadAbility, v.dmcStateRules, validate, ctrl.dmcState);
campusRouter.get('/certificates/:issueId', authenticate, loadAbility, v.issueStateRules, validate, requirePermission('read', 'CardIssue'), ctrl.issueState);
// the campus's school stamp: Super Admin only (update Campus), Settings → Campus settings
campusRouter.get('/stamp', authenticate, loadAbility, requirePermission('update', 'Campus'), ctrl.getStamp);
campusRouter.put('/stamp', authenticate, loadAbility, v.saveStampRules, validate, requirePermission('update', 'Campus'), ctrl.saveStamp);
campusRouter.delete('/stamp', authenticate, loadAbility, requirePermission('update', 'Campus'), ctrl.removeStamp);

module.exports = { meRouter, usersRouter, campusRouter };
