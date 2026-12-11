const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { getSetupRules, campusSetupRules, assignRules, bulkAssignRules } = require('../validators/classFeeAssignment.validator');
const ctrl = require('../controllers/classFeeAssignment.controller');

// Mounted at /campuses/:campusId/fee-class-setup/:classGroupId
const router = Router({ mergeParams: true });

// every class of the campus: fee heads + each class's saved amounts
router.get('/',
  authenticate, loadAbility,
  campusSetupRules, validate,
  requirePermission('manage', 'FeeStructure'),
  ctrl.getCampusSetup);

router.get('/:classGroupId',
  authenticate, loadAbility,
  getSetupRules, validate,
  requirePermission('manage', 'FeeStructure'),
  ctrl.getSetup);

// Many classes at once: { classGroupIds, sessionId, dueDay?, items }
router.post('/',
  authenticate, loadAbility,
  bulkAssignRules, validate,
  requirePermission('manage', 'FeeStructure'),
  ctrl.assign);

router.post('/:classGroupId',
  authenticate, loadAbility,
  assignRules, validate,
  requirePermission('manage', 'FeeStructure'),
  ctrl.assign);

module.exports = router;