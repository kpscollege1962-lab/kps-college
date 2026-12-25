const { query, body, param } = require('express-validator');

const challanIdParamRules = [
  param('challanId').isInt({ min: 1 }).withMessage('Invalid challan ID'),
];

const generateRules = [
  body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required and must be a positive integer'),
  body('month').isInt({ min: 1, max: 12 }).withMessage('month is required and must be between 1 and 12'),
  body('year').isInt({ min: 2000, max: 2100 }).withMessage('year is required and must be a valid year'),
  body('classGroupId').optional().isInt({ min: 1 }).withMessage('classGroupId must be a positive integer'),
  body('classGroupIds').optional().isArray({ max: 100 }), body('classGroupIds.*').isInt({ min: 1 }).toInt(),
  body('feeHeadIds').optional().isArray({ max: 100 }), body('feeHeadIds.*').isInt({ min: 1 }).toInt(),
  body('sectionId').optional().isInt({ min: 1 }).withMessage('sectionId must be a positive integer'),
  body('enrollmentId').optional().isInt({ min: 1 }).withMessage('enrollmentId must be a positive integer'),
  // siblings: 'family' = one family challan for brothers / sisters, 'separate' = one each
  body('siblings').optional().isIn(['family', 'separate']),
  // a family challan by the father (same father CNIC + name) or by the guardian (account / phone)
  body('familyBasis').optional().isIn(['father', 'guardian']),
  // bank account(s) printed on these challans; [] = none; missing = the Cash & bank choice
  body('bankAccountIds').optional().isArray({ max: 5 }).withMessage('Choose at most 5 bank accounts'),
  body('bankAccountIds.*').isInt({ min: 1 }).toInt(),
];

const familyModeRules = [
  body('sessionId').isInt({ min: 1 }).toInt(),
  body('month').isInt({ min: 1, max: 12 }).toInt(),
  body('year').isInt({ min: 2000, max: 2100 }).toInt(),
  body('mode').isIn(['family', 'separate']).withMessage('Family or separate'),
  body('basis').optional().isIn(['father', 'guardian']),
];
const familyNoRules = [
  param('familyNo').matches(/^FM-\d{1,10}$/).withMessage('Invalid family number'),
  query('sessionId').optional().isInt({ min: 1 }).toInt(),
  body('sessionId').optional().isInt({ min: 1 }).toInt(),
];

const listRules = [
  query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required and must be a positive integer'),
  query('classGroupId').optional().isInt({ min: 1 }),
  query('sectionId').optional().isInt({ min: 1 }),
  query('familyNo').optional({ values: 'falsy' }).matches(/^FM-\d{1,10}$/),
  query('status').optional().isIn(['unpaid', 'partial', 'paid', 'overdue', 'cancelled', 'carried', 'open']).withMessage('Invalid status filter'),
  query('month').optional().isInt({ min: 1, max: 12 }),
  query('year').optional().isInt({ min: 2000, max: 2100 }),
  query('search').optional().trim(),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 500 }),
  query('enrollmentId').optional().isInt({ min: 1 }).withMessage('enrollmentId must be a positive integer'),
];

module.exports = { challanIdParamRules, generateRules, listRules, familyModeRules, familyNoRules };