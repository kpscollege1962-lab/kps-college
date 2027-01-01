const { param, query } = require('express-validator');

const campusParam = param('campusId').isInt({ min: 1 }).toInt();

const listRules = [
  campusParam,
  query('kind').optional({ values: 'falsy' }).isIn(['students', 'staff']),
  query('sessionId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('classGroupId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('sectionId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('missing').optional({ values: 'falsy' }).isBoolean().toBoolean(),
  query('search').optional({ values: 'falsy' }).isString().trim().isLength({ max: 60 }),
];

const personRules = [
  campusParam,
  param('kind').isIn(['students', 'staff']).withMessage('Unknown kind'),
  param('id').isInt({ min: 1 }).toInt(),
];

module.exports = { listRules, personRules };
