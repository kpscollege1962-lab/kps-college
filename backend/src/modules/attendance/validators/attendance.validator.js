const { body, param, query } = require('express-validator');

// ── GET /my-sections ─────────────────────────────────────────────────────────────

const getMySectionsRules = [
  query('sessionId')
    .notEmpty().withMessage('Session ID is required')
    .isInt({ min: 1 }).withMessage('Session ID must be a valid identifier'),

  query('date')
    .notEmpty().withMessage('Date is required')
    .isISO8601().withMessage('Date must be a valid date'),
];

// ── POST /sessions ───────────────────────────────────────────────────────────────

const getOrCreateSessionRules = [
  body('date')
    .notEmpty().withMessage('Date is required')
    .isISO8601().withMessage('Date must be a valid date'),

  body('sectionId')
    .optional()
    .isInt({ min: 1 }).withMessage('Section ID must be a valid identifier'),

  body('classGroupId')
    .optional()
    .isInt({ min: 1 }).withMessage('Class ID must be a valid identifier')
    .custom((value, { req }) => {
      if (req.body.sectionId === undefined && value === undefined) {
        throw new Error('classGroupId is required when sectionId is not provided');
      }
      return true;
    }),
];

// ── GET /register  and  PUT /register (one class on one date) ─────────────────────

const monthlyRules = [
  query('sectionId')
    .notEmpty().withMessage('Class is required')
    .isInt({ min: 1 }).withMessage('Class must be a valid identifier'),
  query('month')
    .matches(/^\d{4}-(0[1-9]|1[0-2])$/).withMessage('Month must look like 2026-12'),
];

const getRegisterRules = [
  query('sectionId')
    .notEmpty().withMessage('Class is required')
    .isInt({ min: 1 }).withMessage('Class must be a valid identifier'),

  query('date')
    .notEmpty().withMessage('Date is required')
    .isISO8601().withMessage('Date must be a valid date'),
];

const saveRegisterRules = [
  body('sectionId')
    .notEmpty().withMessage('Class is required')
    .isInt({ min: 1 }).withMessage('Class must be a valid identifier'),

  body('date')
    .notEmpty().withMessage('Date is required')
    .isISO8601().withMessage('Date must be a valid date'),

  body('records')
    .isArray().withMessage('Records must be an array'),

  body('records.*.studentId')
    .notEmpty().withMessage('Student ID is required')
    .isInt({ min: 1 }).withMessage('Student ID must be a valid identifier'),

  body('records.*.status')
    .notEmpty().withMessage('Status is required')
    .isIn(['present', 'absent', 'late', 'leave']).withMessage('Invalid status'),

  body('records.*.remarks')
    .optional({ nullable: true })
    .isString().withMessage('Reason must be text')
    .trim()
    .isLength({ max: 255 }).withMessage('Reason must be at most 255 characters'),

  body('submit')
    .optional()
    .isBoolean().withMessage('submit must be true or false')
    .toBoolean(),
];

// ── PUT /sessions/:attendanceSessionId/records ──────────────────────────────────

const saveRecordsRules = [
  param('attendanceSessionId')
    .isInt({ min: 1 }).withMessage('Invalid attendance session ID'),

  body('records')
    .isArray().withMessage('Records must be an array')
    .notEmpty().withMessage('Records must have at least one entry'),

  body('records.*.studentId')
    .notEmpty().withMessage('Student ID is required')
    .isInt({ min: 1 }).withMessage('Student ID must be a valid identifier'),

  body('records.*.status')
    .notEmpty().withMessage('Status is required')
    .isIn(['present', 'absent', 'late', 'leave']).withMessage('Invalid status'),

  body('records.*.remarks')
    .optional()
    .trim()
    .isLength({ max: 255 }).withMessage('Remarks must be at most 255 characters'),
];

// ── POST /sessions/:attendanceSessionId/submit ──────────────────────────────────

const submitSessionRules = [
  param('attendanceSessionId')
    .isInt({ min: 1 }).withMessage('Invalid attendance session ID'),
];

// ── POST /sessions/:attendanceSessionId/reopen ──────────────────────────────────

const reopenSessionRules = [
  param('attendanceSessionId')
    .isInt({ min: 1 }).withMessage('Invalid attendance session ID'),
];

// ── PATCH /records/:recordId/remarks ────────────────────────────────────────────

const updateRemarksRules = [
  param('recordId')
    .isInt({ min: 1 }).withMessage('Invalid attendance record ID'),

  body('remarks')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 255 }).withMessage('Remarks must be at most 255 characters'),
];

module.exports = {
  getMySectionsRules, getOrCreateSessionRules, saveRecordsRules, submitSessionRules, reopenSessionRules, updateRemarksRules,
  getRegisterRules, saveRegisterRules, monthlyRules,
};
