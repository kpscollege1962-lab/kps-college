const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { challanIdParamRules, generateRules, listRules } = require('../validators/feeChallans.validator');
const ctrl = require('../controllers/feeChallans.controller');
const office = require('../controllers/feeOffice.controller');

// Mounted at /campuses/:campusId/fee-challans — mergeParams: true to access campusId
const router = Router({ mergeParams: true });

// ── Read: the fee office (students see their own via /me/fee-challans) ─────────
router.get('/',
  authenticate, loadAbility,
  listRules, validate,
  requirePermission('read', 'FeeChallan'),
  ctrl.list);

// NOTE: /generate must be defined BEFORE /:challanId to prevent that literal
// string being captured as a challanId param — same rule as classes routes.
router.post('/generate',
  authenticate, loadAbility,
  generateRules, validate,
  requirePermission('create', 'FeeChallan'),
  ctrl.generate);

router.get('/:challanId',
  authenticate, loadAbility,
  challanIdParamRules, validate,
  requirePermission('read', 'FeeChallan'),
  office.challanDetail);

// Removes the late fine and stops it being added (campus admin).
router.post('/:challanId/waive-fine',
  authenticate, loadAbility,
  challanIdParamRules, validate,
  requirePermission('waiveFine', 'FeeChallan'),
  office.waiveFine);

router.patch('/:challanId/cancel',
  authenticate, loadAbility,
  challanIdParamRules, validate,
  requirePermission('cancel', 'FeeChallan'),
  ctrl.cancel);

// ── Mount payments sub-routes ──────────────────────────────────────────────────
router.use('/:challanId/payments', require('./feePayments.routes'));

module.exports = router;