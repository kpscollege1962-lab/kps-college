const { body, param, query } = require('express-validator');

const slot = body('slot').isIn(['form_master', 'exam_controller', 'principal']).withMessage('Choose the signature line');
// the Super Admin may put someone's saved signature on the line
const signer = body('signerUserId').optional({ values: 'null' }).isInt({ min: 1 }).toInt();
const image = (what) => body('image').isString().withMessage(`The ${what} picture is required`).isLength({ max: 450000 }).withMessage(`The ${what} picture is too large`);

const saveMineRules = [image('signature')];
const saveStampRules = [image('stamp')];
const userRules = [param('userId').isInt({ min: 1 }).toInt()];
const saveUserRules = [...userRules, image('signature')];
const classQuery = [query('examId').isInt({ min: 1 }).toInt(), query('classGroupId').isInt({ min: 1 }).toInt()];
const classBody = [body('examId').isInt({ min: 1 }).toInt(), body('classGroupId').isInt({ min: 1 }).toInt()];
const dmcStateRules = classQuery;
const dmcSignRules = [...classBody, slot, body('sectionId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(), signer];
const dmcIssueRules = classBody;
const dmcDecideRules = [...classBody, body('approve').isBoolean().toBoolean(), body('note').optional({ values: 'null' }).isString().isLength({ max: 300 })];
const dmcWithdrawRules = [...classBody, body('reason').isString().trim().notEmpty().withMessage('Write why the DMCs are withdrawn').isLength({ max: 300 })];
const issueStateRules = [param('issueId').isInt({ min: 1 }).toInt()];
const issueSignRules = [...issueStateRules, slot, signer];
const withdrawRules = [param('signatureId').isInt({ min: 1 }).toInt()];

module.exports = {
  saveMineRules, saveStampRules, userRules, saveUserRules,
  dmcStateRules, dmcSignRules, dmcIssueRules, dmcDecideRules, dmcWithdrawRules, issueStateRules, issueSignRules, withdrawRules,
};
