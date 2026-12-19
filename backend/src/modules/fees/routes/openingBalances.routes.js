const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/openingBalances.validator');
const ctrl = require('../controllers/openingBalances.controller');

const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/fee-opening-balances: old unpaid fee per student (Fee setup).
router.get('/', ...guard('read', 'FeeChallan', v.listRules), ctrl.list);
// old dues are an amount: whoever may change fee amounts (Campus Admin / admins), not the Accountant
router.put('/', ...guard('update', 'FeeStructure', v.saveRules), ctrl.save);

module.exports = router;
