const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/feeOffice.validator');
const ctrl = require('../controllers/feeOffice.controller');

const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/fee-reports.
router.get('/defaulters', ...guard('read', 'FeeReports', v.defaultersRules), ctrl.defaulters);
router.get('/collection', ...guard('read', 'FeeReports', v.collectionRules), ctrl.collection);
// fee cards: whoever reads challans (Accountant, Principal, office)
router.get('/fee-cards', ...guard('read', 'FeeChallan', v.feeCardsRules), ctrl.feeCards);
router.get('/month', ...guard('read', 'FeeReports', v.monthSummaryRules), ctrl.monthSummary);

module.exports = router;
