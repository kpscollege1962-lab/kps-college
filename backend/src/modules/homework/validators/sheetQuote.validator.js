const { body, param } = require('express-validator');

const dateRules = [
  param('date').isISO8601({ strict: true }).withMessage('A valid date is required'),
];

const saveRules = [
  ...dateRules,
  body('quote').isString().withMessage('quote is required ("" = no quote)')
    .isLength({ max: 500 }).withMessage('The quote is too long (500 characters at most)'),
];

module.exports = { dateRules, saveRules };
