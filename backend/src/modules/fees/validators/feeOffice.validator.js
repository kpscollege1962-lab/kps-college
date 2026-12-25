const { query, body, param } = require('express-validator');

const sessionQuery = query('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt();

// ── Settings ─────────────────────────────────────────────────────────────────────
const saveSettingsRules = [
  body('lateFineAmount').optional({ values: 'falsy' }).isFloat({ min: 0, max: 100000 }).withMessage('Late fine must be 0 or more'),
  body('fineGraceDays').optional({ values: 'falsy' }).isInt({ min: 0, max: 60 }).withMessage('Grace days must be 0 to 60'),
  body('bankName').optional({ nullable: true }).isString().trim().isLength({ max: 120 }),
  body('bankAccountTitle').optional({ nullable: true }).isString().trim().isLength({ max: 150 }),
  body('bankAccountNo').optional({ nullable: true }).isString().trim().isLength({ max: 60 }),
  body('challanNote').optional({ nullable: true }).isString().trim().isLength({ max: 500 }),
];

// ── Concessions ──────────────────────────────────────────────────────────────────
const KINDS = ['sibling', 'staff_child', 'merit', 'need', 'medical', 'other'];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthField = (name) => body(name).optional({ nullable: true }).matches(MONTH).withMessage('Choose the month');
const listConcessionsRules = [
  sessionQuery,
  query('enrollmentId').optional().isInt({ min: 1 }).toInt(),
  query('activeOnly').optional().isBoolean().toBoolean(),
];
const createConcessionRules = [
  body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt(),
  body('enrollmentId').isInt({ min: 1 }).withMessage('Choose the student').toInt(),
  body('feeHeadId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('duration').optional().isIn(['permanent', 'temporary']).withMessage('Choose permanent or temporary'),
  body('kind').isIn(KINDS).withMessage('Choose the kind of concession'),
  monthField('fromMonth'),
  monthField('toMonth'),
  body('mode').isIn(['percent', 'fixed']).withMessage('Choose percent or fixed amount'),
  body('value').isFloat({ min: 0.01 }).withMessage('Enter the concession value'),
  body('note').optional({ nullable: true }).isString().trim().isLength({ max: 255 }),
];
const concessionSiblingsRules = [
  sessionQuery,
  param('enrollmentId').isInt({ min: 1 }).toInt(),
];
const concessionRoomRules = [
  sessionQuery,
  param('enrollmentId').isInt({ min: 1 }).toInt(),
  query('concessionId').optional().isInt({ min: 1 }).toInt(),
];
const updateConcessionRules = [
  param('concessionId').isInt({ min: 1 }).toInt(),
  body('feeHeadId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('kind').optional().isIn(KINDS),
  monthField('fromMonth'),
  monthField('toMonth'),
  body('mode').optional().isIn(['percent', 'fixed']),
  body('value').optional().isFloat({ min: 0.01 }),
  body('note').optional({ nullable: true }).isString().trim().isLength({ max: 255 }),
  body('isActive').optional().isBoolean().toBoolean(),
];

// ── Collection counter ───────────────────────────────────────────────────────────
// allCampuses: both campuses (joining a brother / sister of the other campus)
const searchStudentsRules = [sessionQuery, query('q').optional().isString().trim().isLength({ max: 100 }), query('allCampuses').optional().isBoolean().toBoolean()];
const studentAccountRules = [sessionQuery, param('enrollmentId').isInt({ min: 1 }).toInt()];
const siblingsRules = [...studentAccountRules, query('basis').optional().isIn(['father', 'guardian'])];
const familyChallanRules = [
  param('enrollmentId').isInt({ min: 1 }).toInt(),
  body('sessionId').isInt({ min: 1 }).withMessage('sessionId is required').toInt(),
  body('basis').optional().isIn(['father', 'guardian']).withMessage('By father or by guardian'),
];
const familyCodeRules = [
  param('enrollmentId').isInt({ min: 1 }).toInt(),
  body('mode').isIn(['join', 'separate', 'auto']).withMessage('join, separate or auto'),
  body('withEnrollmentId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
];

// ── Reports ──────────────────────────────────────────────────────────────────────
const defaultersRules = [
  sessionQuery,
  query('classGroupId').optional().isInt({ min: 1 }).toInt(),
  query('sectionId').optional().isInt({ min: 1 }).toInt(),
  query('dueFrom').optional({ values: 'falsy' }).isISO8601(),
  query('dueTo').optional({ values: 'falsy' }).isISO8601(),
  query('minBalance').optional({ values: 'falsy' }).isFloat({ min: 0 }).toFloat(),
  query('maxBalance').optional({ values: 'falsy' }).isFloat({ min: 0 }).toFloat(),
  query('minMonths').optional({ values: 'falsy' }).isInt({ min: 1, max: 24 }).toInt(),
];
// fee cards: a class / section, or one student (enrollmentId)
const feeCardsRules = [
  sessionQuery,
  query('classGroupId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('sectionId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('enrollmentId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  // "12,15,40": the students of the challans being printed (at most 500)
  query('enrollmentIds').optional({ values: 'falsy' })
    .customSanitizer((v) => String(v).split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0))
    .custom((list) => {
      if (!list.length || list.length > 500) throw new Error('enrollmentIds: 1 to 500 students');
      return true;
    }),
];
const collectionRules = [
  query('from').isISO8601().withMessage('from date is required'),
  query('to').isISO8601().withMessage('to date is required')
    .custom((to, { req }) => {
      if (String(to) < String(req.query.from)) throw new Error('"To" must be on or after "From"');
      return true;
    }),
];
const monthSummaryRules = [
  sessionQuery,
  query('month').isInt({ min: 1, max: 12 }).toInt(),
  query('year').isInt({ min: 2000, max: 2100 }).toInt(),
];

// ── Challan / payment actions ────────────────────────────────────────────────────
const voidPaymentRules = [
  param('paymentId').isInt({ min: 1 }).toInt(),
  body('reason').isString().trim().notEmpty().withMessage('Give the reason for voiding').isLength({ max: 255 }),
];

module.exports = {
  saveSettingsRules, listConcessionsRules, createConcessionRules, updateConcessionRules, concessionSiblingsRules, concessionRoomRules,
  searchStudentsRules, studentAccountRules, siblingsRules, familyChallanRules, familyCodeRules, defaultersRules, feeCardsRules, collectionRules, monthSummaryRules, voidPaymentRules,
};
