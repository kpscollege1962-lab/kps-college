const { body, param } = require('express-validator');

const paymentIdParamRules = [
  param('paymentId').isInt({ min: 1 }).withMessage('Invalid payment ID'),
];

const createPaymentRules = [
  body('amount').isFloat({ min: 0.01 }).withMessage('amount is required and must be greater than 0'),
  body('paymentDate').optional({ values: 'falsy' }).isISO8601().withMessage('paymentDate must be a valid date'),
  body('method').optional().isIn(['cash', 'bank_transfer', 'online', 'cheque']).withMessage('Invalid payment method'),
  body('referenceNo').optional().trim().isLength({ max: 100 }),
  body('notes').optional().trim(),
  body('accountId').optional({ values: 'falsy' }).isInt({ min: 1 }).withMessage('Invalid account'),
  // the slip of an individual print being paid; none = the whole challan
  body('part').optional({ values: 'falsy' }).isIn(['fees', 'facilities', 'fines']).withMessage('Invalid slip'),
];

const batchPaymentRules = [
  body('items').isArray({ min: 1, max: 200 }).withMessage('Enter at least one amount'),
  body('items.*.challanId').isInt({ min: 1 }).withMessage('Invalid challan').toInt(),
  body('items.*.amount').isFloat({ min: 0.01 }).withMessage('Each amount must be more than 0').toFloat(),
  ...createPaymentRules.slice(1),
];

module.exports = { paymentIdParamRules, createPaymentRules, batchPaymentRules };