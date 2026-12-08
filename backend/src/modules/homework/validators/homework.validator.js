const { query, body, param } = require('express-validator');

const homeworkIdParamRules = [
  param('homeworkId').isInt({ min: 1 }).withMessage('Invalid homework ID'),
];

const listRules = [
  query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required'),
  query('classGroupId').optional().isInt({ min: 1 }).withMessage('classGroupId must be a positive integer'),
  query('sectionId').optional().isInt({ min: 1 }).withMessage('sectionId must be a positive integer'),
  query('dueDate').optional().isISO8601().withMessage('dueDate must be a valid date'),
  query('mine').optional().isBoolean().toBoolean(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
];

const createRules = [
  body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required'),
  body('classGroupId').isInt({ min: 1 }).withMessage('classGroupId is required'),
  body('sectionId').isInt({ min: 1 }).withMessage('sectionId is required'),
  body('subjectId').isInt({ min: 1 }).withMessage('subjectId is required'),
  body('type').isIn(['homework', 'classwork', 'special']).withMessage('type must be homework, classwork or special'),
  body('title').trim().notEmpty().withMessage('Title is required').isLength({ max: 200 }),
  body('description').optional({ values: 'falsy' }).trim(),
  body('assignedDate').isISO8601().withMessage('A valid assignedDate is required'),
  body('dueDate').isISO8601().withMessage('A valid dueDate is required'),
];

const updateRules = [
  ...homeworkIdParamRules,
  body('type').optional().isIn(['homework', 'classwork', 'special']).withMessage('type must be homework, classwork or special'),
  body('title').optional({ values: 'falsy' }).trim().notEmpty().isLength({ max: 200 }),
  body('description').optional({ values: 'falsy' }).trim(),
  body('assignedDate').optional().isISO8601().withMessage('assignedDate must be a valid date'),
  body('dueDate').optional().isISO8601().withMessage('dueDate must be a valid date'),
];

module.exports = { homeworkIdParamRules, listRules, createRules, updateRules };