const { body } = require('express-validator');

// Date sheet → Add exam subject
const examSubject = [
  body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Type the subject name (2 to 100 letters)'),
  body('parentId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid subject').toInt(),
];

module.exports = { examSubject };
