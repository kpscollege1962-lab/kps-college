const { body, param, query } = require('express-validator');

const id = (n) => param(n).isInt({ min: 1 }).toInt();
const date = (n) => body(n).optional({ values: 'null' }).custom((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(String(v))).withMessage(`${n} must be a date`);
const text = (n, max) => body(n).optional({ nullable: true }).isString().trim().isLength({ max });
const testId = id('testId');
const applicantId = id('applicantId');

const testFields = [
  date('testDate'),
  body('startTime').optional({ values: 'falsy' }).matches(/^\d{2}:\d{2}$/).withMessage('Time as HH:MM'),
  text('venue', 120),
  body('feeAmount').optional({ values: 'null' }).isFloat({ min: 0, max: 1000000 }).toFloat(),
  body('passPercent').optional().isFloat({ min: 1, max: 100 }).toFloat(),
  text('instructions', 2000),
];

// multipart (photo): strings; the service trims and checks.
const applicantFields = [
  body('fullName').optional().isString().isLength({ max: 150 }),
  body('fatherName').optional({ nullable: true }).isString().isLength({ max: 150 }),
  body('gender').optional({ values: 'falsy' }).isIn(['male', 'female']),
  body('dateOfBirth').optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/),
  body('bFormNo').optional({ nullable: true }).isString().isLength({ max: 20 }),
  body('fatherCnic').optional({ nullable: true }).isString().isLength({ max: 20 }),
  body('phone').optional({ nullable: true }).isString().isLength({ max: 30 }),
  body('address').optional({ nullable: true }).isString().isLength({ max: 255 }),
  body('previousSchool').optional({ nullable: true }).isString().isLength({ max: 150 }),
  body('previousClass').optional({ nullable: true }).isString().isLength({ max: 50 }),
  body('remarks').optional({ nullable: true }).isString().isLength({ max: 255 }),
  body('classGroupId').optional().isInt({ min: 1 }).toInt(),
];

module.exports = {
  testId: [testId],
  create: [body('sessionId').isInt({ min: 1 }).toInt(), body('name').isString().trim().notEmpty().withMessage('Name the test').isLength({ max: 120 }), ...testFields],
  update: [testId, body('name').optional().isString().trim().notEmpty().isLength({ max: 120 }), ...testFields],
  status: [testId, body('status').isIn(['open', 'closed', 'declared'])],
  classPapers: [
    testId, id('classGroupId'),
    body('papers').isArray({ max: 15 }),
    body('papers.*.subjectId').isInt({ min: 1 }).toInt(),
    body('papers.*.totalMarks').isFloat({ min: 1, max: 1000 }).toFloat(),
    body('papers.*.passMarks').optional({ values: 'null' }).isFloat({ min: 0, max: 1000 }).toFloat(),
  ],
  applicants: [
    testId,
    query('classGroupId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    query('decision').optional({ values: 'falsy' }).isIn(['pending', 'admitted', 'waiting', 'rejected']),
    query('q').optional({ values: 'falsy' }).isString().isLength({ max: 60 }),
  ],
  createApplicant: [testId, body('fullName').isString().trim().notEmpty().withMessage("Write the applicant's name"), body('classGroupId').isInt({ min: 1 }).withMessage('Choose the class applied for').toInt(), ...applicantFields],
  updateApplicant: [testId, applicantId, ...applicantFields],
  applicantId: [testId, applicantId],
  fee: [testId, applicantId, body('accountId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt()],
  undoFee: [testId, applicantId, text('reason', 255)],
  rollNumbers: [testId, body('overwrite').optional().isBoolean().toBoolean(), body('start').optional().isInt({ min: 1, max: 999999 }).toInt()],
  marks: [testId, query('classGroupId').isInt({ min: 1 }).toInt()],
  saveMarks: [
    testId, body('classGroupId').isInt({ min: 1 }).toInt(),
    body('rows').isArray({ max: 500 }),
    body('rows.*.applicantId').isInt({ min: 1 }).toInt(),
    body('rows.*.absent').optional().isBoolean().toBoolean(),
    body('rows.*.marks').optional().isObject(),
  ],
  merit: [testId, query('classGroupId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt()],
  decision: [testId, applicantId, body('decision').isIn(['pending', 'waiting', 'rejected']), text('note', 255)],
  admit: [
    testId, applicantId,
    body('grNo').isString().trim().notEmpty().withMessage('Enter the GR number').isLength({ max: 30 }),
    body('sectionId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
    date('admissionDate'),
    text('admissionNo', 30),
  ],
};
