const { body, param, query } = require('express-validator');

// Step 38: exclusions, exam fines, sitting plan, rooms, progress reports, class tests, paper makers.
const id = (name) => param(name).isInt({ min: 1 }).toInt();
const optQid = (name) => query(name).optional({ values: 'falsy' }).isInt({ min: 1 }).toInt();
const optBid = (name) => body(name).optional({ values: 'null' }).isInt({ min: 1 }).toInt();
const ids = (name, max = 500) => [body(name).optional().isArray({ max }), body(`${name}.*`).isInt({ min: 1 }).toInt()];
const text = (name, max) => body(name).optional({ nullable: true }).isString().trim().isLength({ max });
const ymd = (name) => body(name).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('Choose the date');
const hm = (name) => body(name).optional({ values: 'falsy' }).matches(/^\d{2}:\d{2}$/).withMessage('Time as HH:MM');
const examId = id('examId');

module.exports = {
  examId: [examId],
  // exclusions
  addExclusion: [examId, optBid('classGroupId'), optBid('sectionId'), ...ids('enrollmentIds'), text('reason', 255)],
  exclusionId: [examId, id('exclusionId')],
  // exam fines
  fines: [examId, query('status').optional({ values: 'falsy' }).isIn(['unpaid', 'paid', 'waived']), optQid('classGroupId'), query('q').optional().isString().trim().isLength({ max: 60 })],
  addFines: [
    examId, body('enrollmentIds').isArray({ min: 1, max: 500 }).withMessage('Choose the students'), body('enrollmentIds.*').isInt({ min: 1 }).toInt(),
    body('kind').isIn(['absent', 'late', 'admit_card', 'misconduct', 'answer_sheet', 'other']),
    body('amount').isFloat({ min: 1, max: 1000000 }).withMessage('Enter the fine amount').toFloat(), text('note', 255), optBid('paperId'),
    body('onFeeCard').optional().isBoolean().toBoolean(),
  ],
  fineAbsentees: [examId, body('amount').isFloat({ min: 1, max: 1000000 }).withMessage('Enter the fine amount').toFloat(), ...ids('paperIds', 300), body('onFeeCard').optional().isBoolean().toBoolean()],
  fineId: [examId, id('fineId')],
  fineOnFeeCard: [examId, id('fineId'), body('onFeeCard').isBoolean().withMessage('Choose yes or no').toBoolean()],
  collectFine: [examId, id('fineId'), optBid('accountId'), body('date').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/)],
  waiveFine: [examId, id('fineId'), body('reason').isString().trim().notEmpty().withMessage('Write why the fine is waived').isLength({ max: 255 })],
  // sitting plan
  makePlan: [
    examId, body('roomIds').isArray({ min: 1, max: 100 }).withMessage('Choose the rooms'), body('roomIds.*').isInt({ min: 1 }).toInt(),
    ...ids('classGroupIds', 100), body('mode').optional().isIn(['mix', 'class']),
    // step 45: own plans for these paper days (none = the whole-exam plan); shuffle = new seats every day
    body('days').optional().isArray({ max: 60 }), body('days.*').isISO8601({ strict: true }).withMessage('A day is not a date'),
    body('shuffle').optional().isBoolean().toBoolean(),
  ],
  planDay: [examId, query('day').optional().isISO8601({ strict: true }).withMessage('day must be a date')],
  copyPlan: [
    examId,
    body('from').matches(/^(all|\d{4}-\d{2}-\d{2})$/).withMessage('Copy from: the whole-exam plan or a day'),
    body('to').isArray({ min: 1, max: 60 }).withMessage('Choose the day(s) to copy to'),
    body('to.*').isISO8601({ strict: true }).withMessage('A day must be a date'),
  ],
  moveSeat: [
    examId, id('enrollmentId'), body('roomId').isInt({ min: 1 }).toInt(), body('row').isInt({ min: 1, max: 50 }).toInt(),
    body('col').isInt({ min: 1, max: 50 }).toInt(), body('seat').optional().isInt({ min: 1, max: 3 }).toInt(),
    body('planDay').optional().matches(/^(all|\d{4}-\d{2}-\d{2})$/).withMessage('planDay: all or a date'),
  ],
  // exam duties + the hall supervisor's sheet numbers (step 42)
  duties: [
    examId, optBid('superintendentId'), optBid('deputyId'),
    body('supervisors').optional().isArray({ max: 2000 }),
    body('supervisors.*.date').matches(/^\d{4}-\d{2}-\d{2}$/).withMessage('A duty needs its date'),
    body('supervisors.*.roomId').isInt({ min: 1 }).toInt(),
    body('supervisors.*.staffIds').isArray({ max: 4 }).withMessage('At most 4 supervisors in one hall'),
    body('supervisors.*.staffIds.*').isInt({ min: 1 }).toInt(),
  ],
  hall: [examId, query('date').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/)],
  saveHall: [
    examId, ymd('date'),
    body('records').isArray({ min: 1, max: 1000 }),
    body('records.*.enrollmentId').isInt({ min: 1 }).toInt(),
    body('records.*.paperId').isInt({ min: 1 }).toInt(),
    body('records.*.answerSheetNo').optional({ nullable: true }).isString().trim().isLength({ max: 30 }).withMessage('A sheet number is at most 30 letters'),
    body('records.*.extraSheetNos').optional().isArray({ max: 20 }).withMessage('At most 20 continuation sheets'),
    body('records.*.extraSheetNos.*').isString().trim().isLength({ min: 1, max: 30 }).withMessage('A sheet number is at most 30 letters'),
    body('records.*.singleSheetNos').optional().isArray({ max: 20 }).withMessage('At most 20 continuation sheets'),
    body('records.*.singleSheetNos.*').isString().trim().isLength({ min: 1, max: 30 }),
  ],
  room: [
    body('name').isString().trim().notEmpty().withMessage('Name the room').isLength({ max: 60 }),
    body('rows').isInt({ min: 1, max: 50 }).withMessage('Rows: 1 to 50').toInt(),
    body('cols').isInt({ min: 1, max: 50 }).withMessage('Desks per row: 1 to 50').toInt(),
    body('seatsPerDesk').optional().isInt({ min: 1, max: 3 }).withMessage('Students per desk: 1 to 3').toInt(),
    text('note', 255), body('isActive').optional().isBoolean().toBoolean(), body('sortOrder').optional().isInt({ min: -999, max: 999 }).toInt(),
  ],
  roomId: [id('roomId')],
  // progress reports
  progress: [query('classGroupId').isInt({ min: 1 }).toInt(), optQid('sectionId'), optQid('sessionId')],
  studentProgress: [id('enrollmentId')],
  // class tests / quizzes
  testsList: [
    query('from').optional({ values: 'falsy' }).isISO8601(), query('to').optional({ values: 'falsy' }).isISO8601(),
    optQid('classGroupId'), optQid('sectionId'), query('mine').optional().isBoolean().toBoolean(),
  ],
  createTest: [
    body('classGroupId').isInt({ min: 1 }).toInt(), body('sectionId').isInt({ min: 1 }).withMessage('Choose the section').toInt(),
    body('subjectId').isInt({ min: 1 }).withMessage('Choose the subject').toInt(), optBid('staffId'),
    body('kind').optional().isIn(['test', 'quiz']), body('title').isString().trim().notEmpty().withMessage('Give the test a title').isLength({ max: 150 }),
    text('topic', 2000), ymd('date'), hm('startTime'), body('durationMinutes').optional({ values: 'falsy' }).isInt({ min: 5, max: 600 }).toInt(),
    body('totalMarks').optional({ values: 'null' }).isFloat({ min: 1, max: 1000 }).withMessage('Total marks: 1 to 1000').toFloat(),
    body('tellStudents').optional().isBoolean().toBoolean(),
  ],
  updateTest: [
    id('testId'), body('kind').optional().isIn(['test', 'quiz']), body('title').optional().isString().trim().notEmpty().isLength({ max: 150 }),
    text('topic', 2000), body('date').optional().matches(/^\d{4}-\d{2}-\d{2}$/), body('startTime').optional({ values: 'null' }).custom((v) => v === '' || /^\d{2}:\d{2}$/.test(v)),
    body('durationMinutes').optional({ values: 'null' }).isInt({ min: 5, max: 600 }).toInt(),
    body('totalMarks').optional({ values: 'null' }).isFloat({ min: 1, max: 1000 }).toFloat(), body('tellStudents').optional().isBoolean().toBoolean(),
  ],
  testId: [id('testId')],
  cancelTest: [id('testId'), text('reason', 255)],
  testMarks: [
    id('testId'), body('records').isArray({ max: 200 }), body('records.*.enrollmentId').isInt({ min: 1 }).toInt(),
    body('records.*.attendance').optional({ nullable: true }).isIn(['present', 'absent']),
    body('records.*.marks').optional({ nullable: true }), text('records.*.remarks', 255),
  ],
  // paper makers
  addMakers: [body('staffIds').isArray({ min: 1, max: 200 }).withMessage('Choose the teachers'), body('staffIds.*').isInt({ min: 1 }).toInt(), optBid('examId')],
  makerId: [id('makerId')],
};
