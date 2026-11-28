const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/feeOffice.validator');
const ctrl = require('../controllers/feeOffice.controller');

const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/fee-settings: late fine and challan bank details.
router.get('/', ...guard('read', 'FeeSettings'), ctrl.getSettings);
router.put('/', ...guard('update', 'FeeSettings', v.saveSettingsRules), ctrl.saveSettings);

module.exports = router;
