const { body, param, query } = require('express-validator');

// Examination → Subject papers (step 39)
const overview = [
  query('sessionId').optional().isInt({ min: 1 }).toInt(),
];

const papers = [
  param('subjectId').isInt({ min: 1 }).withMessage('Invalid subject').toInt(),
  param('level').isInt({ min: 0, max: 50 }).withMessage('Invalid class level').toInt(),
  body('names').isArray({ min: 1, max: 8 }).withMessage('A subject has 1 to 8 papers'),
  body('names.*').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Paper name: 2 to 100 letters'),
];

const appointments = [
  body('sessionId').optional().isInt({ min: 1 }).toInt(),
  body('items').isArray({ min: 1, max: 500 }).withMessage('Nothing to save'),
  body('items.*.sectionId').isInt({ min: 1 }).withMessage('Invalid section').toInt(),
  body('items.*.subjectId').isInt({ min: 1 }).withMessage('Invalid paper').toInt(),
  body('items.*.mode').isIn(['teacher', 'office', 'staff']).withMessage('Choose who enters the marks'),
  body('items.*.staffId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid teacher').toInt(),
];

module.exports = { overview, papers, appointments };
