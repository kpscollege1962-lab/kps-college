const { body, param, query } = require('express-validator');

const USED_FOR = ['both', 'timetable', 'exam'];

// ── GET /subjects ──────────────────────────────────────────────────────────────

const listRules = [
  query('page')
    .optional()
    .isInt({ min: 1 }).withMessage('Page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),

  query('search')
    .optional()
    .trim(),

  query('category')
    .optional()
    .isIn(['science', 'arts', 'commerce', 'general']).withMessage('Invalid category filter'),

  query('usedFor')
    .optional()
    .isIn(USED_FOR).withMessage('Invalid "used for" filter'),

  // what may be picked: the timetable ('both' + 'timetable') or exams ('both' + 'exam')
  query('usableFor')
    .optional()
    .isIn(['timetable', 'exam']).withMessage('Invalid "usable for" filter'),
];

const usageRules = [
  body('used_for')
    .optional()
    .isIn(USED_FOR).withMessage('Used for: timetable and exams, timetable only or exams only'),

  body('parent_subject_id')
    .optional({ values: 'undefined' })
    .custom((v) => v === null || (Number.isInteger(Number(v)) && Number(v) > 0)).withMessage('Invalid subject it is split from')
    .customSanitizer((v) => (v === null ? null : Number(v))),
];

// ── :subjectId param ───────────────────────────────────────────────────────────

const idParamRules = [
  param('subjectId')
    .isInt({ min: 1 }).withMessage('Invalid subject ID'),
];

// ── POST /subjects ─────────────────────────────────────────────────────────────

const createRules = [
  body('name')
    .trim()
    .notEmpty().withMessage('Subject name is required')
    .isLength({ max: 100 }).withMessage('Subject name must not exceed 100 characters'),

  body('name_initials')
    .optional()
    .trim()
    .isLength({ max: 20 }).withMessage('Name initials must not exceed 20 characters'),

  body('category')
    .notEmpty().withMessage('Category is required')
    .isIn(['science', 'arts', 'commerce', 'general']).withMessage('Invalid category'),

  ...usageRules,
];

// ── PATCH /subjects/:subjectId ─────────────────────────────────────────────────

const updateRules = [
  ...idParamRules,

  body('name')
    .optional({ values: 'falsy' })
    .trim()
    .notEmpty().withMessage('Subject name must not be empty')
    .isLength({ max: 100 }).withMessage('Subject name must not exceed 100 characters'),

  body('name_initials')
    .optional()
    .trim()
    .isLength({ max: 20 }).withMessage('Name initials must not exceed 20 characters'),

  body('category')
    .optional({ values: 'falsy' })
    .isIn(['science', 'arts', 'commerce', 'general']).withMessage('Invalid category'),

  ...usageRules,
];

// ── POST /subjects/:subjectId/split ────────────────────────────────────────────

const splitRules = [
  ...idParamRules,
  body('parts').isArray({ min: 1, max: 10 }).withMessage('Add at least one part'),
  body('parts.*.name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Part name: 2 to 100 letters'),
  body('parts.*.name_initials').optional({ values: 'null' }).isString().trim().isLength({ max: 20 }).withMessage('Initials: at most 20 letters'),
  body('keepParent').optional().isBoolean().toBoolean(),
];

module.exports = { listRules, idParamRules, createRules, updateRules, splitRules };
