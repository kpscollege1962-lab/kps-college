const { body, param, query } = require('express-validator');

const day = (f) => body(f).optional({ values: 'falsy' }).isISO8601().withMessage('Not a date').customSanitizer((v) => String(v).slice(0, 10));
const id = (f) => param(f).isInt({ min: 1 }).toInt();

const commonFields = () => [
  body('title').optional().isString().isLength({ max: 200 }),
  body('body').optional({ nullable: true }).isString().isLength({ max: 10000 }),
  body('allCampuses').optional().isBoolean().toBoolean(),
  body('campusId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(), // edit: move to this campus
  body('classGroupId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  day('startsOn'), day('endsOn'),
  body('important').optional().isBoolean().toBoolean(),
  body('published').optional().isBoolean().toBoolean(),
];
const noticeFields = [...commonFields(), body('audience').optional().isIn(['everyone', 'students', 'staff'])];

const announcementFields = [
  ...commonFields(),
  body('audience').optional().isIn(['everyone', 'students', 'staff', 'none']),
  body('website').optional().isBoolean().toBoolean(),
  body('linkUrl').optional({ values: 'null' }).isString().trim().isLength({ max: 500 }),
  body('linkLabel').optional({ values: 'null' }).isString().trim().isLength({ max: 60 }),
  body('sendMessage').optional().isBoolean().toBoolean(), // also by WhatsApp / email (messages)
];
const annKey = param('key').matches(/^[nw]\d{1,10}$/).withMessage('Announcement not found');

const todoFields = [
  body('note').optional({ nullable: true }).isString().isLength({ max: 2000 }),
  body('dueDate').optional({ values: 'null' }).isISO8601().withMessage('Not a date').customSanitizer((v) => (v ? String(v).slice(0, 10) : null)),
  body('done').optional().isBoolean().toBoolean(),
];

module.exports = {
  createTodo: [body('title').isString().trim().notEmpty().withMessage('Write the task').isLength({ max: 200 }), ...todoFields],
  updateTodo: [param('todoId').isInt({ min: 1 }).toInt(), body('title').optional().isString().trim().notEmpty().isLength({ max: 200 }), ...todoFields],
  todoId: [param('todoId').isInt({ min: 1 }).toInt()],
  createNotice: [body('title').isString().trim().notEmpty().withMessage('Write a title'), ...noticeFields],
  updateNotice: [id('noticeId'), ...noticeFields],
  noticeId: [id('noticeId')],
  createAnnouncement: [body('title').isString().trim().notEmpty().withMessage('Write a title'), ...announcementFields],
  updateAnnouncement: [annKey, body('title').isString().trim().notEmpty().withMessage('Write a title'), ...announcementFields],
  announcementKey: [annKey],
  // multipart from the student (attachment): values are strings; the service checks the rest
  createMine: [
    body('type').isIn(['leave', 'complaint', 'document']).withMessage('Choose leave, complaint or document'),
    body('documentType').optional({ values: 'falsy' }).isString().isLength({ max: 40 }),
    body('subject').optional({ values: 'falsy' }).isString().isLength({ max: 200 }),
    body('details').optional({ values: 'falsy' }).isString().isLength({ max: 5000 }),
    day('fromDate'), day('toDate'),
  ],
  requestId: [id('requestId')],
  list: [
    query('type').optional({ values: 'falsy' }).isIn(['leave', 'complaint', 'document']),
    query('status').optional({ values: 'falsy' }).isIn(['open', 'pending', 'in_progress', 'approved', 'rejected', 'resolved', 'issued', 'cancelled']),
    query('classGroupId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    query('sectionId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    query('q').optional({ values: 'falsy' }).isString().isLength({ max: 60 }),
  ],
  answer: [
    id('requestId'),
    body('status').optional().isIn(['pending', 'in_progress', 'approved', 'rejected', 'resolved', 'issued']),
    body('reply').optional({ nullable: true }).isString().isLength({ max: 5000 }),
  ],
};
