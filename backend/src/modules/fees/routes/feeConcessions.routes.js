const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/feeOffice.validator');
const ctrl = require('../controllers/feeOffice.controller');

const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/fee-concessions. Never deleted: switched off with isActive false.
router.get('/', ...guard('read', 'FeeConcession', v.listConcessionsRules), ctrl.listConcessions);
// permanent (sibling) concession: the father CNIC + name check and the brothers / sisters (both campuses)
router.get('/siblings/:enrollmentId', ...guard('read', 'FeeConcession', v.concessionSiblingsRules), ctrl.concessionSiblings);
router.get('/room/:enrollmentId', ...guard('read', 'FeeConcession', v.concessionRoomRules), ctrl.concessionRoom);
router.post('/', ...guard('create', 'FeeConcession', v.createConcessionRules), ctrl.createConcession);
router.patch('/:concessionId', ...guard('update', 'FeeConcession', v.updateConcessionRules), ctrl.updateConcession);

module.exports = router;
