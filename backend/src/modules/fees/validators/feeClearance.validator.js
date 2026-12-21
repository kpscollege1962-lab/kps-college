const { query, body, param } = require('express-validator');

const listRules = [
  query('view').optional().isIn(['waiting', 'closed', 'reopened']).withMessage('Unknown list'),
  query('q').optional().isString().isLength({ max: 80 }),
];
const studentRules = [param('studentId').isInt({ min: 1 }).toInt()];
const closeRules = [
  ...studentRules,
  body('note').optional({ values: 'null' }).isString().isLength({ max: 300 }).withMessage('Note: at most 300 letters'),
];
const reopenRules = [
  param('clearanceId').isInt({ min: 1 }).toInt(),
  body('reason').isString().trim().isLength({ min: 1, max: 300 }).withMessage('Write why the account is reopened'),
];
const leaversRules = [
  query('status').optional().isIn(['all', 'blocked', 'ready', 'issued']).withMessage('Unknown status'),
  query('q').optional().isString().isLength({ max: 80 }),
  query('from').optional({ values: 'falsy' }).isISO8601().withMessage('From: a date'),
  query('to').optional({ values: 'falsy' }).isISO8601().withMessage('To: a date'),
];
module.exports = { listRules, studentRules, closeRules, reopenRules, leaversRules };
