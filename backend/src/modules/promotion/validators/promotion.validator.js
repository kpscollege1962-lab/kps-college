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
  // the classes promoted now (none = every class); the others stay in this session for now
  body('classGroupIds').optional().isArray({ min: 1, max: 100 }).withMessage('Tick the classes to promote'),
  body('classGroupIds.*').isInt({ min: 1 }).toInt(),
];

// undo the promotion of whole classes (their students back to this session)
const undoRules = [
  campusParam,
  body('sessionId').isInt({ min: 1 }).withMessage('Session is required').toInt(),
  body('classGroupIds').isArray({ min: 1, max: 100 }).withMessage('Choose the classes'),
  body('classGroupIds.*').isInt({ min: 1 }).toInt(),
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

// who moves to another campus at promotion (step 72); toCampusId null = nobody
const moveRuleRules = [
  campusParam,
  body('toCampusId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Choose the campus').toInt(),
  body('who').optional().isIn(['boys', 'girls', 'all']).withMessage('Choose who moves: boys, girls or every student'),
  body('level').optional({ values: 'null' }).isInt({ min: 0, max: 50 }).withMessage('Choose the class').toInt(),
];

module.exports = { previewRules, promoteRules, undoRules, moveUpRules, moveRuleRules };
