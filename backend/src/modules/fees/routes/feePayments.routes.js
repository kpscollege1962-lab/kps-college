const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { createPaymentRules } = require('../validators/feePayments.validator');
const { voidPaymentRules } = require('../validators/feeOffice.validator');
const ctrl = require('../controllers/feePayments.controller');
const office = require('../controllers/feeOffice.controller');

// Mounted at /campuses/:campusId/fee-challans/:challanId/payments
const router = Router({ mergeParams: true });

// Receive a payment (accountant and admins).
router.post('/',
  authenticate, loadAbility,
  createPaymentRules, validate,
  requirePermission('create', 'FeePayment'),
  ctrl.create);

// Void a payment made by mistake (admins): kept with who / when / why, no longer counts.
router.post('/:paymentId/void',
  authenticate, loadAbility,
  voidPaymentRules, validate,
  requirePermission('void', 'FeePayment'),
  office.voidPayment);

module.exports = router;
