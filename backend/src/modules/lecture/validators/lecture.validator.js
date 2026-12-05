const { body, param, query } = require('express-validator');

const id = (n) => param(n).isInt({ min: 1 }).toInt();
const optInt = (where, n, min = 1) => where(n).optional({ values: 'falsy' }).isInt({ min }).toInt();
const optDate = (where, n) => where(n).optional({ values: 'falsy' }).isISO8601().withMessage('Invalid date');
const BACKGROUNDS = ['plain', 'lined', 'grid', 'dark'];

const chapters = [
  body('chapters').isArray({ max: 300 }).withMessage('Chapters must be a list'),
  body('chapters.*.title').isString().trim().isLength({ min: 1, max: 200 }).withMessage('Each chapter needs a title'),
  body('chapters.*.startPage').isInt({ min: 1 }).toInt().withMessage('First page must be a number'),
  body('chapters.*.endPage').isInt({ min: 1 }).toInt().withMessage('Last page must be a number'),
  body('chapters.*.courseChapterId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
];

const logBody = (create) => [
  (create ? body('classGroupId').isInt({ min: 1 }) : body('classGroupId').optional().isInt({ min: 1 })).toInt(),
  (create ? body('subjectId').isInt({ min: 1 }) : body('subjectId').optional().isInt({ min: 1 })).toInt(),
  body('sectionId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  (create ? body('taughtOn').isISO8601() : body('taughtOn').optional().isISO8601()).withMessage('Choose the date'),
  body('materialId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('chapterId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('staffId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('pages').optional({ nullable: true }).isString().isLength({ max: 60 }),
  body('topic').optional({ nullable: true }).isString().isLength({ max: 255 }),
  body('notes').optional({ nullable: true }).isString().isLength({ max: 4000 }),
];

const syllabusPair = [id('classGroupId'), id('subjectId')];

module.exports = {
  syllabusList: [optInt(query, 'classGroupId'), optInt(query, 'subjectId'), query('academicLevel').optional({ values: 'falsy' }).isString().isLength({ max: 40 })],
  syllabusPair,
  syllabusClass: [id('classGroupId')],
  syllabusSave: [
    ...syllabusPair,
    body('items').isArray({ max: 200 }).withMessage('The chapters list is missing'),
    body('items.*.title').isString().trim().isLength({ min: 1, max: 200 }).withMessage('Each row needs a chapter / topic'),
    body('items.*.courseChapterId').optional({ nullable: true }).isInt({ min: 1 }),
    body('items.*.startDate').optional({ nullable: true, values: 'falsy' }).isISO8601().withMessage('Invalid date'),
    body('items.*.endDate').optional({ nullable: true, values: 'falsy' }).isISO8601().withMessage('Invalid date'),
    body('items.*.details').optional({ nullable: true }).isString().isLength({ max: 2000 }),
    body('submit').optional().isBoolean().toBoolean(),
    body('approve').optional().isBoolean().toBoolean(),
  ],
  syllabusPlan: [id('planId')],
  syllabusSendBack: [id('planId'), body('note').optional({ nullable: true }).isString().isLength({ max: 2000 })],
  syllabusDone: [id('itemId'), body('done').isBoolean().toBoolean(), optDate(body, 'date')],
  materials: [
    optInt(query, 'classGroupId'), optInt(query, 'subjectId'),
    query('staffId').optional({ values: 'falsy' }).isInt({ min: 0 }).toInt(),
    query('academicLevel').optional({ values: 'falsy' }).isString().isLength({ max: 40 }),
    query('q').optional({ values: 'falsy' }).isString().trim().isLength({ max: 100 }),
  ],
  materialId: [id('materialId')],
  // multipart: fields arrive as text; the service checks them again
  createMaterial: [
    body('classGroupId').isInt({ min: 1 }).withMessage('Choose the class'),
    body('subjectId').isInt({ min: 1 }).withMessage('Choose the subject'),
    body('title').optional().isString().isLength({ max: 200 }),
    body('description').optional().isString().isLength({ max: 4000 }),
    body('pageCount').optional({ values: 'falsy' }).isInt({ min: 1 }),
    body('staffId').optional({ values: 'falsy' }).isInt({ min: 1 }),
  ],
  updateMaterial: [
    id('materialId'),
    body('title').optional().isString().isLength({ max: 200 }),
    body('description').optional({ nullable: true }).isString().isLength({ max: 4000 }),
    body('pageCount').optional({ values: 'falsy' }).isInt({ min: 1 }),
  ],
  saveChapters: [id('materialId'), ...chapters],

  boardId: [id('boardId')],
  openBoard: [
    optInt(body, 'materialId'), optInt(body, 'classGroupId'), optInt(body, 'subjectId'),
    body('title').optional({ nullable: true }).isString().isLength({ max: 200 }),
    body('background').optional().isIn(BACKGROUNDS),
  ],
  updateBoard: [
    id('boardId'),
    body('title').optional().isString().isLength({ max: 200 }),
    body('background').optional().isIn(BACKGROUNDS),
    body('pageCount').optional().isInt({ min: 1 }).toInt(),
  ],
  page: [id('boardId'), id('pageNo')],
  savePage: [id('boardId'), id('pageNo'), body('strokes').isArray().withMessage('Nothing to save')],

  logs: [
    optDate(query, 'from'), optDate(query, 'to'),
    optInt(query, 'classGroupId'), optInt(query, 'sectionId'), optInt(query, 'subjectId'), optInt(query, 'staffId'), optInt(query, 'materialId'),
    query('limit').optional().isInt({ min: 1, max: 1000 }).toInt(),
  ],
  logId: [id('logId')],
  createLog: logBody(true),
  updateLog: [id('logId'), ...logBody(false)],

  my: [optInt(query, 'subjectId')],
};
