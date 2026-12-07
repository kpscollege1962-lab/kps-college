const { query, body } = require('express-validator');

const listRules = [
  query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt(),
  query('feeHeadId').isInt({ min: 1 }).withMessage('Choose a fee head').toInt(),
  query('classGroupId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('sectionId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('onlyOwn').optional().isBoolean().toBoolean(),
];
const saveRules = [
  body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt(),
  body('feeHeadId').isInt({ min: 1 }).withMessage('Choose a fee head').toInt(),
  body('items').isArray({ min: 1, max: 1000 }).withMessage('items must be a list'),
  body('items.*.enrollmentId').isInt({ min: 1 }).toInt(),
  body('items.*.amount').optional({ values: 'null' }).isFloat({ min: 0, max: 10000000 }).withMessage('Amount must be 0 or more').toFloat(),
  body('items.*.note').optional({ values: 'null' }).isString().isLength({ max: 120 }),
];
const summaryRules = [query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt()];
module.exports = { listRules, saveRules, summaryRules };
