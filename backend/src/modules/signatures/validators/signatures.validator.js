const { body, param, query } = require('express-validator');

const slot = body('slot').isIn(['principal', 'exam_controller']).withMessage('Choose the signature line');

const saveMineRules = [
  body('image').isString().withMessage('The signature picture is required').isLength({ max: 450000 }).withMessage('The signature picture is too large'),
];
const dmcStateRules = [
  query('examId').isInt({ min: 1 }).toInt(),
  query('classGroupId').isInt({ min: 1 }).toInt(),
];
const dmcSignRules = [
  body('examId').isInt({ min: 1 }).toInt(),
  body('classGroupId').isInt({ min: 1 }).toInt(),
  slot,
];
const issueStateRules = [param('issueId').isInt({ min: 1 }).toInt()];
const issueSignRules = [...issueStateRules, slot];
const withdrawRules = [param('signatureId').isInt({ min: 1 }).toInt()];
const stampRules = [param('campusId').isInt({ min: 1 }).toInt()];
const saveStampRules = [...stampRules, ...saveMineRules];

module.exports = { stampRules, saveStampRules, saveMineRules, dmcStateRules, dmcSignRules, issueStateRules, issueSignRules, withdrawRules };
