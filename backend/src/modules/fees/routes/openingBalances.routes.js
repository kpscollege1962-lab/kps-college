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
router.put('/', ...guard('create', 'FeeChallan', v.saveRules), ctrl.save);

module.exports = router;
