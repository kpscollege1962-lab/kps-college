const { body, param, query } = require('express-validator');

// ── GET /enrollments ───────────────────────────────────────────────────────────

const listRules = [
  query('campusId')
    .optional()
    .isInt({ min: 1 }).withMessage('Campus ID must be a valid identifier'),

  query('sessionId')
    .optional()
    .isInt({ min: 1 }).withMessage('Session ID must be a valid identifier'),

  query('classGroupId')
    .optional()
    .isInt({ min: 1 }).withMessage('Class ID must be a valid identifier'),

  query('sectionId')
    .optional()
    .isInt({ min: 1 }).withMessage('Section ID must be a valid identifier'),

  query('status')
    .optional()
    .isIn(['active', 'transferred', 'withdrawn', 'passed_out', 'completed'])
    .withMessage('status must be one of: active, transferred, withdrawn, passed_out, completed'),

  query('search')
    .optional()
    .trim(),

  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
];

// ── :enrollmentId param ────────────────────────────────────────────────────────

const idParamRules = [
  param('enrollmentId')
    .isInt({ min: 1 }).withMessage('Invalid enrollment ID'),
];

// ── POST /enrollments ──────────────────────────────────────────────────────────

const createRules = [
  body('campusId')
    .notEmpty().withMessage('Campus is required')
    .isInt({ min: 1 }).withMessage('Campus ID must be a valid identifier'),

  body('sessionId')
    .notEmpty().withMessage('Session is required')
    .isInt({ min: 1 }).withMessage('Session ID must be a valid identifier'),

  body('studentId')
    .notEmpty().withMessage('Student is required')
    .isInt({ min: 1 }).withMessage('Student ID must be a valid identifier'),

  body('classGroupId')
    .notEmpty().withMessage('Class is required')
    .isInt({ min: 1 }).withMessage('Class ID must be a valid identifier'),

  body('sectionId')
    .optional()
    .isInt({ min: 1 }).withMessage('Section ID must be a valid identifier'),
];

// ── GET /enrollments/eligible-students ────────────────────────────────────────

const eligibleStudentsRules = [
  query('sessionId')
    .notEmpty().withMessage('Session ID is required')
    .isInt({ min: 1 }).withMessage('Session ID must be a valid identifier'),

  query('q')
    .optional()
    .trim(),
];

// ── PATCH /enrollments/:enrollmentId/status ───────────────────────────────────

const statusRules = [
  ...idParamRules,
  body('status').isIn(['active', 'withdrawn', 'transferred']).withMessage('Status must be active, withdrawn or transferred'),
  body('date').optional({ values: 'falsy' }).isISO8601().withMessage('Date must be a valid date'),
  body('reason').optional({ values: 'null' }).isString().trim().isLength({ max: 255 }).withMessage('Reason is too long (255 characters at most)'),
];

// ── PATCH /enrollments/:enrollmentId/class ────────────────────────────────────

const classRules = [
  ...idParamRules,
  body('classGroupId').isInt({ min: 1 }).withMessage('Class is required').toInt(),
  body('sectionId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Section ID must be a valid identifier').toInt(),
];

module.exports = { listRules, idParamRules, createRules, deleteRules: idParamRules, eligibleStudentsRules, statusRules, classRules };
