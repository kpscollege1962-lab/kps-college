const { body, param, query } = require('express-validator');

const id = (name) => param(name).isInt({ min: 1 }).toInt();
const qid = (name) => query(name).isInt({ min: 1 }).toInt();
const optQid = (name) => query(name).optional({ values: 'falsy' }).isInt({ min: 1 }).toInt();
const bid = (name) => body(name).isInt({ min: 1 }).toInt();
const date = (name) => body(name).optional({ values: 'null' }).custom((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage(`${name} must be a date`);
const text = (name, max) => body(name).optional({ nullable: true }).isString().trim().isLength({ max });
const examId = id('examId');

const examFields = (create) => [
  ...(create ? [bid('sessionId'), body('name').isString().trim().notEmpty().withMessage('Name the exam').isLength({ max: 120 })]
    : [body('name').optional().isString().trim().notEmpty().withMessage('Name the exam').isLength({ max: 120 })]),
  body('kind').optional().isIn(['test', 'mid_term', 'final', 'other']),
  date('startDate'), date('endDate'),
  body('passPercent').optional().isFloat({ min: 1, max: 100 }).withMessage('Pass percentage: 1 to 100').toFloat(),
  body('passPolicy').optional().isIn(['paper', 'aggregate']).withMessage('Pass policy: single paper or aggregate marks'),
  date('resultDeclareOn'),
  body('gradeScale').optional().isArray({ min: 1, max: 15 }),
  body('gradeScale.*.grade').optional().isString().trim().isLength({ min: 1, max: 5 }),
  body('gradeScale.*.min').optional().isFloat({ min: 0, max: 100 }).toFloat(),
  body('gradeScale.*.remark').optional({ nullable: true }).isString().trim().isLength({ max: 40 }),
  text('instructions', 2000), text('rollPrefix', 10), text('datesheetRules', 5000),
  // overall result of the session on the result card (step 32)
  body('overallPolicy').optional({ values: 'null' }).isObject().withMessage('Overall result: invalid'),
  body('overallPolicy.mode').optional().isIn(['this', 'sum', 'weighted']).withMessage('Overall result: this exam, all added or weighted'),
  body('overallPolicy.exams').optional().isArray({ max: 12 }),
  body('overallPolicy.exams.*.examId').optional().isInt({ min: 1 }).toInt(),
  body('overallPolicy.exams.*.weight').optional({ values: 'null' }).isFloat({ min: 0, max: 100 }).toFloat(),
  body('overallPolicy.note').optional({ values: 'null' }).isString().trim().isLength({ max: 200 }),
];

module.exports = {
  list: [optQid('sessionId')],
  examId: [examId],
  create: examFields(true),
  update: [examId, ...examFields(false)],
  status: [examId, body('status').isIn(['draft', 'scheduled', 'marking', 'published']), body('force').optional().isBoolean().toBoolean()],
  classPapers: [
    examId, id('classGroupId'),
    body('papers').isArray({ max: 30 }),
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
    // who enters the marks of a paper in each section (the timetable teacher, the exam office or a
    // named teacher), saved with the papers
    body('markers').optional().isArray({ max: 400 }),
    body('markers.*.sectionId').isInt({ min: 1 }).withMessage('Invalid section').toInt(),
    body('markers.*.subjectId').isInt({ min: 1 }).withMessage('Invalid paper').toInt(),
    body('markers.*.mode').isIn(['teacher', 'office', 'staff']).withMessage('Choose who enters the marks'),
    body('markers.*.staffId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid teacher').toInt(),
  ],
  postponePaper: [
    examId, id('paperId'),
    body('date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Choose the new date'),
    body('startTime').optional({ values: 'falsy' }).matches(/^\d{2}:\d{2}$/).withMessage('Time as HH:MM'),
    body('reason').optional({ nullable: true }).isString().trim().isLength({ max: 255 }),
    body('tellStudents').optional().isBoolean().toBoolean(),
    body('tellStaff').optional().isBoolean().toBoolean(),
    body('bothCampuses').optional().isBoolean().toBoolean(),
  ],
  copyPapers: [
    examId, bid('fromClassGroupId'), body('toClassGroupIds').isArray({ min: 1, max: 50 }), body('toClassGroupIds.*').isInt({ min: 1 }).toInt(),
    body('markers').optional().isArray({ max: 400 }),
    body('markers.*.sectionId').isInt({ min: 1 }).withMessage('Invalid section').toInt(),
    body('markers.*.subjectId').isInt({ min: 1 }).withMessage('Invalid paper').toInt(),
    body('markers.*.mode').isIn(['teacher', 'office', 'staff']).withMessage('Choose who enters the marks'),
    body('markers.*.staffId').optional({ values: 'null' }).isInt({ min: 1 }).withMessage('Invalid teacher').toInt(),
  ],
  candidates: [examId, optQid('classGroupId'), optQid('sectionId')],
  rollNumbers: [examId, body('overwrite').optional().isBoolean().toBoolean(), body('start').optional().isInt({ min: 1, max: 99999999 }).toInt(),
    body('mode').optional().isIn(['running', 'classwise', 'grno']), body('classGroupId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
    body('academicLevel').optional({ values: 'null' }).isIn(['pre_primary', 'primary', 'middle', 'secondary', 'higher_secondary'])],
  setRoll: [examId, id('enrollmentId'), body('rollNo').optional({ nullable: true }).isString().trim().isLength({ max: 20 })],
  awardList: [examId, id('paperId'), qid('sectionId')],
  weightage: [
    examId, id('paperId'),
    body('attendanceMarks').optional({ values: 'null' }).isFloat({ min: 0, max: 1000 }).withMessage('Attendance marks: 0 or more').toFloat(),
    body('performanceMarks').optional({ values: 'null' }).isFloat({ min: 0, max: 1000 }).withMessage('Class performance marks: 0 or more').toFloat(),
  ],
  saveAwardList: [
    examId, id('paperId'), bid('sectionId'),
    body('submit').optional().isBoolean().toBoolean(),
    body('records').isArray({ max: 200 }),
    body('records.*.enrollmentId').isInt({ min: 1 }).toInt(),
    body('records.*.attendance').optional({ nullable: true }).isIn(['present', 'absent', 'exempt']),
    body('records.*.marks').optional({ nullable: true }),
    body('records.*.objMarks').optional({ nullable: true }),
    body('records.*.subjMarks').optional({ nullable: true }),
    // weightage parts (step 65)
    body('records.*.paperMarks').optional({ nullable: true }),
    body('records.*.attendanceMarks').optional({ nullable: true }),
    body('records.*.performanceMarks').optional({ nullable: true }),
    // numbers of the extra answer sheets given in the hall (step 40)
    body('records.*.extraSheetNos').optional({ nullable: true }).isArray({ max: 20 }).withMessage('At most 20 extra sheets per student'),
    body('records.*.extraSheetNos.*').isString().trim().isLength({ min: 1, max: 30 }).withMessage('Extra sheet number: up to 30 letters'),
    body('records.*.remarks').optional({ nullable: true }).isString().trim().isLength({ max: 255 }),
    body('records.*.answerSheetNo').optional({ nullable: true }).isString().trim().isLength({ max: 30 }),
  ],
  unlock: [examId, id('paperId'), bid('sectionId'), text('reason', 255)],
  results: [examId, qid('classGroupId'), optQid('sectionId')],
  remarks: [
    examId, bid('classGroupId'), bid('sectionId'),
    body('entries').isArray({ max: 200 }),
    body('entries.*.enrollmentId').isInt({ min: 1 }).toInt(),
    body('entries.*.remarks').optional({ nullable: true }).isString().trim().isLength({ max: 500 }),
  ],
  analysis: [examId, optQid('classGroupId')],
  gazette: [examId, optQid('classGroupId')],
  absentees: [examId, query('date').optional({ values: 'falsy' }).isISO8601()],
  files: [examId, query('kind').optional({ values: 'falsy' }).isIn(['question', 'answer_key', 'model'])],
  upload: [examId, id('paperId'), body('kind').isIn(['question', 'answer_key', 'model']).withMessage('Choose question paper, answer key or model paper'), text('note', 255)],
  updateFile: [examId, id('fileId'), body('approve').optional().isBoolean().toBoolean(), body('sharedWithStudents').optional().isBoolean().toBoolean()],
  fileId: [examId, id('fileId')],
  answerSheet: [examId, id('paperId'), id('enrollmentId')],
  // serial number of a question paper answered on the paper (step 74); empty = none / taken back
  paperSerial: [examId, id('paperId'), id('enrollmentId'), body('serialNo').optional({ values: 'falsy' }).isString().trim().isLength({ max: 20 }).withMessage('Choose a serial number')],
  extraSheet: [examId, id('paperId'), id('enrollmentId'), param('index').isInt({ min: 0, max: 49 }).toInt()],
};
