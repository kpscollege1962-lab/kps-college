const { query, body, param } = require('express-validator');
const { CATEGORIES } = require('../utils/categories');

const optDate = (f) => query(f).optional({ values: 'falsy' }).isISO8601().withMessage('A date');
const ruleId = [param('ruleId').isInt({ min: 1 }).toInt()];
const recordId = [param('recordId').isInt({ min: 1 }).toInt()];
const studentId = [param('studentId').isInt({ min: 1 }).toInt()];

const rulesList = [query('all').optional().isBoolean().toBoolean()];
const createRule = [
  body('title').isString().trim().isLength({ min: 1, max: 200 }).withMessage('Write the rule (at most 200 letters)'),
  body('body').optional({ values: 'null' }).isString().isLength({ max: 5000 }).withMessage('Details: at most 5000 letters'),
];
const updateRule = [
  ...ruleId,
  body('title').optional().isString().trim().isLength({ min: 1, max: 200 }).withMessage('Write the rule (at most 200 letters)'),
  body('body').optional({ values: 'null' }).isString().isLength({ max: 5000 }).withMessage('Details: at most 5000 letters'),
  body('isActive').optional().isBoolean().toBoolean(),
  body('sortOrder').optional().isInt({ min: 0, max: 100000 }).toInt(),
];
const people = [
  query('kind').isIn(['student', 'staff']).withMessage('Students or staff'),
  query('q').optional().isString().isLength({ max: 80 }),
];
const recordsList = [
  query('kind').optional().isIn(['student', 'staff']).withMessage('Students or staff'),
  query('q').optional().isString().isLength({ max: 80 }),
  optDate('from'), optDate('to'),
  query('category').optional({ values: 'falsy' }).isIn(Object.keys(CATEGORIES)).withMessage('Unknown kind of record'),
  query('studentId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('staffId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
];
// multipart: every value arrives as text
const recordFields = [
  body('incidentDate').isISO8601().withMessage('Choose the date'),
  body('category').isIn(Object.keys(CATEGORIES)).withMessage('Choose what kind of record it is'),
  body('title').isString().trim().isLength({ min: 1, max: 200 }).withMessage('Write what happened (at most 200 letters)'),
  body('details').optional({ values: 'falsy' }).isString().isLength({ max: 5000 }).withMessage('Details: at most 5000 letters'),
  body('actionTaken').optional({ values: 'falsy' }).isString().isLength({ max: 300 }).withMessage('Action taken: at most 300 letters'),
  body('ruleId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
];
const createRecord = [
  body('kind').isIn(['student', 'staff']).withMessage('Students or staff'),
  body('studentId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  body('staffId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  ...recordFields,
];
const createStudentRecord = [...studentId, ...recordFields];
const clearanceList = [
  query('view').optional().isIn(['waiting', 'closed', 'reopened']).withMessage('Unknown list'),
  query('q').optional().isString().isLength({ max: 80 }),
];
const close = [...studentId, body('note').optional({ values: 'null' }).isString().isLength({ max: 300 }).withMessage('Note: at most 300 letters')];
const reopen = [
  param('clearanceId').isInt({ min: 1 }).toInt(),
  body('reason').isString().trim().isLength({ min: 1, max: 300 }).withMessage('Write why the account is reopened'),
];

module.exports = {
  ruleId, recordId, studentId, rulesList, createRule, updateRule, people, recordsList, createRecord, createStudentRecord,
  clearanceList, close, reopen,
};
