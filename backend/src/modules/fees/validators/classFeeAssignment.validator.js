const { query, body, param } = require('express-validator');

const classGroupIdParamRules = [
  param('classGroupId').isInt({ min: 1 }).withMessage('Invalid class ID'),
];

const getSetupRules = [
  ...classGroupIdParamRules,
  query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required and must be a positive integer'),
];

const itemRules = [
  body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required and must be a positive integer'),
  body('dueDay').optional({ values: 'null' }).isInt({ min: 1, max: 31 }).withMessage('Due day must be between 1 and 31').toInt(),
  body('items').optional().isArray({ max: 100 }),
  body('items.*.feeHeadId').isInt({ min: 1 }).withMessage('Invalid feeHeadId in items').toInt(),
  body('items.*.amount').isFloat({ min: 0, max: 10000000 }).withMessage('Amounts cannot be negative').toFloat(),
];

const campusSetupRules = [
  query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required and must be a positive integer').toInt(),
];

// one class (URL) or many classes (body.classGroupIds on the collection route)
const assignRules = [...classGroupIdParamRules, ...itemRules];
const bulkAssignRules = [
  body('classGroupIds').isArray({ min: 1, max: 100 }).withMessage('Choose at least one class'),
  body('classGroupIds.*').isInt({ min: 1 }).toInt(),
  ...itemRules,
];

module.exports = { classGroupIdParamRules, getSetupRules, campusSetupRules, assignRules, bulkAssignRules };