const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const { batchPaymentRules } = require('../validators/feePayments.validator');
const payments = require('../controllers/feePayments.controller');
const validate          = require('../../../middlewares/validate');
const { challanIdParamRules, generateRules, listRules, familyModeRules, familyNoRules } = require('../validators/feeChallans.validator');
const { createPaymentRules } = require('../validators/feePayments.validator');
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

// ── Siblings: family challans (before /:challanId) ─────────────────────────────
router.post('/families',
  authenticate, loadAbility,
  familyModeRules, validate,
  requirePermission('create', 'FeeChallan'),
  ctrl.familyMode);

router.get('/families/:familyNo',
  authenticate, loadAbility,
  familyNoRules, validate,
  requirePermission('read', 'FeeChallan'),
  ctrl.family);

router.post('/families/:familyNo/payments',
  authenticate, loadAbility,
  familyNoRules, createPaymentRules, validate,
  requirePermission('create', 'FeePayment'),
  ctrl.familyPay);

// Several challans paid at once (one transaction: all saved or none).
router.post('/payments/batch',
  authenticate, loadAbility,
  batchPaymentRules, validate,
  requirePermission('create', 'FeePayment'),
  payments.batch);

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