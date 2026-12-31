const { query, body } = require('express-validator');

const listRules = [
  query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt(),
  query('classGroupId').isInt({ min: 1 }).withMessage('Choose a class').toInt(),
];
const saveRules = [
  body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt(),
  body('classGroupId').isInt({ min: 1 }).withMessage('Choose a class').toInt(),
  body('rows').isArray({ max: 500 }).withMessage('rows must be a list'),
  body('rows.*.enrollmentId').isInt({ min: 1 }).toInt(),
  body('rows.*.amount').optional({ values: 'falsy' }).isFloat({ min: 0, max: 10000000 }).withMessage('Amount must be 0 or more').toFloat(),
  body('rows.*.note').optional({ values: 'null' }).isString().isLength({ max: 120 }),
  body('apply').optional().isIn(['next', 'now']),
];
module.exports = { listRules, saveRules };
