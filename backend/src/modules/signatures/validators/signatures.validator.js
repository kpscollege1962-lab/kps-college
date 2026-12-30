const { body, param, query } = require('express-validator');

const image = (what) => body('image').isString().withMessage(`The ${what} picture is required`).isLength({ max: 450000 }).withMessage(`The ${what} picture is too large`);

const saveMineRules = [image('signature')];
const saveStampRules = [image('stamp')];
const userRules = [param('userId').isInt({ min: 1 }).toInt()];
const saveUserRules = [...userRules, image('signature')];
const classQuery = [query('examId').isInt({ min: 1 }).toInt(), query('classGroupId').isInt({ min: 1 }).toInt()];
const dmcStateRules = classQuery;
const modeRule = (k) => body(`modes.${k}`).optional().isIn(['manual', 'digital']).withMessage('Choose Manual or Digital');
const saveModesRules = [body('modes').isObject().withMessage('Choose the signing'), ...['dmc', 'certificate', 'exam_papers', 'fee_papers'].map(modeRule)];
const printRules = [query('doc').isIn(['exam_papers', 'fee_papers']).withMessage('Unknown document'), query('receivers').optional().isBoolean().toBoolean()];
const issueStateRules = [param('issueId').isInt({ min: 1 }).toInt()];

module.exports = {
  saveMineRules, saveStampRules, userRules, saveUserRules, dmcStateRules, issueStateRules, saveModesRules, printRules,
};
