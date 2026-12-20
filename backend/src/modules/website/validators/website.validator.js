const { body, param } = require('express-validator');
const { SECTIONS } = require('../utils/defaults');

const idParam = param('id').isInt({ min: 1 }).toInt();
const day = (field) => body(field).optional({ values: 'null' }).isISO8601({ strict: true }).withMessage('Choose a valid date').bail().customSanitizer((v) => String(v).slice(0, 10));
const campus = body('campusId').optional({ values: 'null' }).customSanitizer((v) => (v === '' || v === 'all' ? null : v))
  .custom((v) => v === null || Number.isInteger(Number(v))).withMessage('Unknown campus').customSanitizer((v) => (v === null ? null : Number(v)));
const flag = (field) => body(field).optional().isBoolean().toBoolean();

const announcementRules = (create) => [
  ...(create ? [] : [idParam]),
  (create ? body('title') : body('title').optional()).isString().trim().notEmpty().withMessage('Write a title').isLength({ max: 200 }),
  body('body').optional({ values: 'null' }).isString().isLength({ max: 5000 }),
  body('linkUrl').optional({ values: 'null' }).isString().trim().isLength({ max: 500 }),
  body('linkLabel').optional({ values: 'null' }).isString().trim().isLength({ max: 60 }),
  campus,
  day('startsOn'),
  day('endsOn'),
  flag('isPinned'),
  flag('isPublished'),
  body('portalAudience').optional().isIn(['none', 'everyone', 'students', 'staff']).withMessage('Choose who sees it in the portal'),
];

// multipart: the text fields arrive as strings
const uploadRules = [
  body('album').optional().isString().trim().isLength({ max: 80 }),
  body('caption').optional().isString().trim().isLength({ max: 200 }),
  campus,
  flag('isFeatured'),
];

const photoRules = [
  idParam,
  body('album').optional().isString().trim().isLength({ max: 80 }),
  body('caption').optional({ values: 'null' }).isString().trim().isLength({ max: 200 }),
  campus,
  flag('isFeatured'),
  flag('isPublished'),
  body('sortOrder').optional().isInt({ min: -9999, max: 9999 }).toInt(),
];

const renameAlbumRules = [
  body('from').isString().isLength({ min: 1, max: 80 }),
  body('to').isString().trim().notEmpty().withMessage('Write the new album name').isLength({ max: 80 }),
];

const sectionRules = [
  param('section').isIn(SECTIONS).withMessage('Unknown section'),
  body('data').isObject().withMessage('Nothing to save'),
];

module.exports = { idParam, announcementRules, uploadRules, photoRules, renameAlbumRules, sectionRules };
