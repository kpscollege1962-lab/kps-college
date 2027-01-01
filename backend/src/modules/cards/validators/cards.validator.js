const { body, param, query } = require('express-validator');
const { TEMPLATE_KINDS, PRINTOUT_KINDS } = require('../../../constants/cardKinds');

const id = (name) => param(name).isInt({ min: 1 }).toInt();
const date = (name) => body(name).optional({ values: 'falsy' }).matches(/^\d{4}-\d{2}-\d{2}$/).withMessage(`${name} must be a date`);
const templateFields = (create) => [
  create
    ? body('name').isString().trim().notEmpty().withMessage('Name the template').isLength({ max: 120 })
    : body('name').optional().isString().trim().notEmpty().withMessage('Name the template').isLength({ max: 120 }),
  body('kind').optional().isIn(TEMPLATE_KINDS),
  body('audience').optional().isIn(['student', 'staff', 'any']),
  create ? body('design').isObject().withMessage('The design is missing') : body('design').optional().isObject(),
  body('shared').optional().isBoolean().toBoolean(),
  body('category').optional({ values: 'null' }).isString().trim().isLength({ max: 60 }).withMessage('A category has at most 60 letters'),
];

module.exports = {
  listTemplates: [query('archived').optional().isBoolean().toBoolean()],
  templateId: [id('templateId')],
  createTemplate: templateFields(true),
  updateTemplate: [id('templateId'), ...templateFields(false), body('archived').optional().isBoolean().toBoolean()],
  people: [
    query('type').isIn(['student', 'staff']),
    query('classGroupId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    query('sectionId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    query('search').optional().isString().trim().isLength({ max: 100 }),
    query('templateId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    query('sessionId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  ],
  person: [param('type').isIn(['student', 'staff']), id('personId')],
  createIssue: [
    body('templateId').isInt({ min: 1 }).toInt(),
    body('title').optional().isString().trim().isLength({ max: 150 }),
    body('audience').isIn(['student', 'staff']),
    date('issueDate'), date('validUntil'),
    body('people').isArray({ min: 1, max: 3000 }).withMessage('Choose who gets it (up to 3000 at a time)'),
    body('people.*.id').isInt({ min: 1 }).toInt(),
    body('people.*.extraText').optional({ nullable: true }).isString().isLength({ max: 300 }),
  ],
  documentPrint: [
    id('templateId'),
    body('audience').isIn(['student', 'staff']),
    date('date'),
    body('extraText').optional({ nullable: true }).isString().isLength({ max: 300 }),
    body('ids').isArray({ min: 1, max: 1000 }).withMessage('Tick who to print it for (up to 1000 at a time)'),
    body('ids.*').isInt({ min: 1 }).toInt(),
  ],
  purpose: [param('purpose').isIn(PRINTOUT_KINDS).withMessage('Unknown printout')],
  setUse: [
    param('purpose').isIn(PRINTOUT_KINDS).withMessage('Unknown printout'),
    // a design id | 'builtin' (old layout) | null (the ready-made default)
    body('templateId').optional({ values: 'null' })
      .custom((v) => v === 'builtin' || (Number.isInteger(Number(v)) && Number(v) > 0)).withMessage('Choose a design')
      .customSanitizer((v) => (v === 'builtin' ? v : Number(v))),
  ],
  issueId: [id('issueId')],
  updateIssue: [id('issueId'), body('title').optional().isString().trim().notEmpty().isLength({ max: 150 }), date('validUntil')],
  withdraw: [id('issueId'), body('reason').optional({ nullable: true }).isString().isLength({ max: 255 })],
  updateItem: [
    id('issueId'), id('itemId'),
    body('status').optional().isIn(['issued', 'withdrawn']),
    body('reason').optional({ nullable: true }).isString().isLength({ max: 255 }),
    body('extraText').optional({ nullable: true }).isString().isLength({ max: 300 }),
  ],
  code: [param('code').isString().trim().isLength({ min: 4, max: 16 }).matches(/^[A-Za-z0-9]+$/)],
};
