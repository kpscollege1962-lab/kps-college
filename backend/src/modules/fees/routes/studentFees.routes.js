const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/studentFees.validator');
const ctrl = require('../controllers/studentFees.controller');

const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/student-fees: a student's own amount for a fee head.
router.get('/', ...guard('read', 'FeeStructure', v.listRules), ctrl.list);
router.get('/summary', ...guard('read', 'FeeStructure', v.summaryRules), ctrl.summary);
router.put('/', ...guard('manage', 'FeeStructure', v.saveRules), ctrl.save);
// one student: every fee head with the class amount and the student's own amount (Collect fee)
router.get('/student/:enrollmentId', ...guard('read', 'FeeStructure', v.oneRules), ctrl.one);
router.put('/student/:enrollmentId', ...guard('manage', 'FeeStructure', v.saveOneRules), ctrl.saveOne);

module.exports = router;
