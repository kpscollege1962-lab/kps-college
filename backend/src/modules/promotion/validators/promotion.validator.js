const { body, param, query } = require('express-validator');

const campusParam = param('campusId').isInt({ min: 1 }).withMessage('Invalid campus').toInt();
const percentRule = (f) => f.isFloat({ min: 0, max: 100 }).withMessage('The promotion percentage must be 0 to 100').toFloat();

const previewRules = [
  campusParam,
  query('sessionId').isInt({ min: 1 }).withMessage('Session is required').toInt(),
  query('examId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  percentRule(query('percent').optional({ values: 'falsy' })),
];

const promoteRules = [
  campusParam,
  body('sessionId').isInt({ min: 1 }).withMessage('Session is required').toInt(),
  body('examId').isInt({ min: 1 }).withMessage('Choose the exam').toInt(),
  percentRule(body('percent').exists().withMessage('Type the promotion percentage')),
];

const moveUpRules = [
  campusParam,
  param('promotionId').isInt({ min: 1 }).toInt(),
  body('reason').isIn(['re_exam', 'affidavit', 'other']).withMessage('Choose the reason: re-exam, affidavit or other'),
  body('note').optional({ values: 'null' }).isString().trim().isLength({ max: 300 }).withMessage('The note is too long (300 letters)'),
  body('passOut').optional().isBoolean().toBoolean(),
  body('classGroupId').if(body('passOut').not().equals('true')).optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('sectionId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
];

module.exports = { previewRules, promoteRules, moveUpRules };
