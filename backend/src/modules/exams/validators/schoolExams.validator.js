const { query, body, param } = require('express-validator');

const id = [param('id').isInt({ min: 1 }).toInt()];
const level = [param('level').isInt({ min: 0, max: 100 }).toInt()];
const examFields = [
  body('name').optional().isString().trim().isLength({ min: 1, max: 120 }),
  body('kind').optional().isIn(['test', 'mid_term', 'final', 'other']),
  body('startDate').optional({ values: 'null' }).matches(/^(\d{4}-\d{2}-\d{2})?$/),
  body('endDate').optional({ values: 'null' }).matches(/^(\d{4}-\d{2}-\d{2})?$/),
  body('passPercent').optional().isFloat({ min: 1, max: 100 }).toFloat(),
  body('passPolicy').optional().isIn(['paper', 'aggregate']).withMessage('Pass policy: single paper or aggregate marks'),
  body('resultDeclareOn').optional({ values: 'null' }).matches(/^(\d{4}-\d{2}-\d{2})?$/),
  body('gradeScale').optional().isArray({ min: 1, max: 15 }),
  body('gradeScale.*.grade').optional().isString().trim().isLength({ min: 1, max: 5 }),
  body('gradeScale.*.min').optional().isFloat({ min: 0, max: 100 }).toFloat(),
  body('gradeScale.*.remark').optional({ nullable: true }).isString().trim().isLength({ max: 40 }),
  body('instructions').optional({ values: 'null' }).isString().isLength({ max: 2000 }),
  body('datesheetRules').optional({ values: 'null' }).isString().isLength({ max: 5000 }),
  body('rollPrefix').optional({ values: 'null' }).isString().trim().isLength({ max: 10 }),
];
module.exports = {
  list: [query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt()],
  create: [
    body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt(),
    body('campusIds').optional().isArray({ max: 10 }), body('campusIds.*').isInt({ min: 1 }).toInt(),
    body('fromExamId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
    ...examFields,
  ],
  id,
  update: [...id, ...examFields],
  status: [...id, body('status').isIn(['draft', 'scheduled', 'marking', 'published']), body('force').optional().isBoolean().toBoolean()],
  level: [...id, ...level],
  papers: [
    ...id, ...level,
    body('papers').isArray({ max: 40 }),
    body('papers.*.subjectId').isInt({ min: 1 }).toInt(),
    body('papers.*.date').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/),
    body('papers.*.startTime').optional({ values: 'falsy' }).matches(/^\d{2}:\d{2}$/).withMessage('Time as HH:MM'),
    body('papers.*.durationMinutes').optional({ values: 'falsy' }).isInt({ min: 5, max: 600 }).toInt(),
    body('papers.*.totalMarks').isFloat({ min: 1, max: 1000 }).toFloat(),
    body('papers.*.mode').optional({ values: 'null' }).isIn(['written', 'oral']).withMessage('A paper is written or oral'),
    body('papers.*.objMarks').optional({ values: 'null' }).isFloat({ min: 0, max: 1000 }).withMessage('Objective / Oral marks: 0 to the total').toFloat(),
    // weightage (step 65): marks for attendance / class performance inside the total
    body('papers.*.attendanceMarks').optional({ values: 'null' }).isFloat({ min: 0, max: 1000 }).withMessage('Attendance marks: 0 or more').toFloat(),
    body('papers.*.performanceMarks').optional({ values: 'null' }).isFloat({ min: 0, max: 1000 }).withMessage('Class performance marks: 0 or more').toFloat(),
    body('papers.*.passPercent').optional({ values: 'null' }).isFloat({ gt: 0, max: 100 }).withMessage('Pass percentage: more than 0, at most 100').toFloat(),
    // who enters the marks, per section of the level's classes on every campus
    body('markers').optional().isArray({ max: 600 }),
    body('markers.*.sectionId').isInt({ min: 1 }).withMessage('Invalid section').toInt(),
    body('markers.*.subjectId').isInt({ min: 1 }).withMessage('Invalid paper').toInt(),
    body('markers.*.mode').isIn(['teacher', 'office', 'staff']).withMessage('Choose who enters the marks'),
    body('markers.*.staffId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid teacher').toInt(),
  ],
  rollNumbers: [
    ...id,
    body('mode').optional().isIn(['classwise', 'running', 'grno']),
    body('start').optional().isInt({ min: 1, max: 99999999 }).toInt(),
    body('overwrite').optional().isBoolean().toBoolean(),
    body('level').optional({ values: 'null' }).isInt({ min: 0, max: 100 }).toInt(),
  ],
};
