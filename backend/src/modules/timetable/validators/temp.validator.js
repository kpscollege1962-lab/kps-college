const { body, param, query } = require('express-validator');
const { campusIdParamRules } = require('./timetable.validator');

const tempIdParam = [param('tempId').isInt({ min: 1 }).withMessage('Invalid temporary timetable')];
const datesRule = (optional) => {
  const chain = body('dates');
  return (optional ? chain.optional() : chain).isArray({ min: 1, max: 31 }).withMessage('Pick 1 to 31 dates');
};

const listTempsRules = [...campusIdParamRules, query('sessionId').optional().isInt({ min: 1 })];
const tempOnRules = [...campusIdParamRules, query('date').isISO8601().withMessage('Invalid date')];
const getTempRules = [...campusIdParamRules, ...tempIdParam];
const createTempRules = [
  ...campusIdParamRules,
  body('sessionId').isInt({ min: 1 }).withMessage('Session is required'),
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 120 }),
  body('reason').optional({ nullable: true }).isString().isLength({ max: 500 }),
  datesRule(false),
  body('dates.*').isISO8601().withMessage('Invalid date'),
  body('copyFrom').optional({ nullable: true }).isInt({ min: 0 }),
];
const updateTempRules = [
  ...campusIdParamRules, ...tempIdParam,
  body('title').optional().trim().notEmpty().withMessage('Title is required').isLength({ max: 120 }),
  body('reason').optional({ nullable: true }).isString().isLength({ max: 500 }),
  datesRule(true),
  body('dates.*').optional().isISO8601().withMessage('Invalid date'),
];

const printSettingsRules = [
  ...campusIdParamRules,
  body('effectiveFrom').optional({ nullable: true, checkFalsy: true }).isISO8601().withMessage('Invalid date'),
  body('signers').optional().isArray({ max: 25 }),
  body('signers.*').optional().isString().isLength({ max: 60 }),
  body('reports').optional().isObject(),
];

module.exports = { listTempsRules, tempOnRules, getTempRules, createTempRules, updateTempRules, printSettingsRules };
