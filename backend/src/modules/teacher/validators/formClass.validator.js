const { query, body, param } = require('express-validator');
const { updateRules } = require('../../students/validators/students.validator');

const listRules = [
  query('campusId').isInt({ min: 1 }).withMessage('campusId is required').toInt(),
  query('classGroupId').isInt({ min: 1 }).withMessage('classGroupId is required').toInt(),
  query('sectionId').isInt({ min: 1 }).withMessage('sectionId is required').toInt(),
];

// Same field rules as the office edit; the service refuses the locked fields.
const updateStudentRules = [
  body('campusId').isInt({ min: 1 }).withMessage('campusId is required').toInt(),
  ...updateRules,
];

// Photo (multipart field "photo"): campusId in the query, as the body is read after these rules.
const photoRules = [
  param('studentId').isInt({ min: 1 }).toInt(),
  query('campusId').isInt({ min: 1 }).withMessage('campusId is required').toInt(),
];

module.exports = { listRules, updateStudentRules, photoRules };
