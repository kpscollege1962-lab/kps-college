const { body, param, query } = require('express-validator');

const id = (f) => param(f).isInt({ min: 1 }).toInt();
const day = (f) => body(f).optional({ values: 'falsy' }).isISO8601().withMessage('Not a date').customSanitizer((v) => String(v).slice(0, 10));
const text = (f, max) => body(f).optional({ nullable: true }).isString().isLength({ max });

const bookFields = [
  text('author', 200), text('publisher', 200), text('isbn', 30), text('category', 80), text('edition', 40), text('language', 40), text('shelf', 60), text('notes', 2000),
  body('publishYear').optional({ values: 'falsy' }).isInt({ min: 1000, max: 2100 }).toInt(),
  body('price').optional({ values: 'null' }).isFloat({ min: 0, max: 10000000 }),
];

module.exports = {
  settings: [
    body('loanDaysStudent').optional().isInt({ min: 1, max: 365 }).toInt(),
    body('loanDaysStaff').optional().isInt({ min: 1, max: 365 }).toInt(),
    body('maxBooksStudent').optional().isInt({ min: 1, max: 50 }).toInt(),
    body('maxBooksStaff').optional().isInt({ min: 1, max: 50 }).toInt(),
    body('finePerDay').optional().isFloat({ min: 0, max: 100000 }).toFloat(),
    body('graceDays').optional().isInt({ min: 0, max: 60 }).toInt(),
    body('maxRenewals').optional().isInt({ min: 0, max: 20 }).toInt(),
  ],
  books: [
    query('q').optional({ values: 'falsy' }).isString().isLength({ max: 100 }),
    query('category').optional({ values: 'falsy' }).isString().isLength({ max: 80 }),
    query('available').optional().isBoolean().toBoolean(),
    query('includeInactive').optional().isBoolean().toBoolean(),
  ],
  createBook: [
    body('title').isString().trim().notEmpty().withMessage('Write the title').isLength({ max: 255 }), ...bookFields,
    body('copies').optional().isInt({ min: 1, max: 200 }).toInt(),
    body('accessionNos').optional().isArray({ max: 200 }), body('accessionNos.*').isString().trim().notEmpty().isLength({ max: 30 }),
    day('acquiredOn'),
  ],
  updateBook: [id('bookId'), body('title').optional().isString().trim().notEmpty().isLength({ max: 255 }), ...bookFields, body('isActive').optional().isBoolean().toBoolean()],
  bookId: [id('bookId')],
  addCopies: [id('bookId'), body('count').optional().isInt({ min: 1, max: 200 }).toInt(),
    body('accessionNos').optional().isArray({ max: 200 }), body('accessionNos.*').isString().trim().notEmpty().isLength({ max: 30 }), day('acquiredOn')],
  updateCopy: [id('copyId'), body('status').optional().isIn(['available', 'lost', 'damaged', 'withdrawn']), text('conditionNote', 255)],
  borrowers: [query('q').isString().isLength({ min: 2, max: 60 }).withMessage('Type at least 2 letters')],
  borrower: [param('type').isIn(['student', 'staff']), id('personId')],
  issue: [
    body('accessionNo').optional({ values: 'falsy' }).isString().trim().isLength({ max: 30 }),
    body('copyId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
    body('borrowerType').isIn(['student', 'staff']).withMessage('Choose the borrower'),
    body('borrowerId').isInt({ min: 1 }).toInt(),
    day('dueOn'),
  ],
  loanId: [id('loanId')],
  returnBook: [id('loanId'), body('condition').optional().isIn(['ok', 'damaged', 'lost']),
    body('damageFine').optional({ values: 'null' }).isFloat({ min: 0, max: 10000000 }),
    body('lostFine').optional({ values: 'null' }).isFloat({ min: 0, max: 10000000 }), text('notes', 255)],
  loans: [query('state').optional().isIn(['open', 'overdue', 'returned', 'all']), query('q').optional({ values: 'falsy' }).isString().isLength({ max: 100 }),
    query('borrowerType').optional({ values: 'falsy' }).isIn(['student', 'staff'])],
  fines: [query('status').optional().isIn(['unpaid', 'paid', 'waived', 'all'])],
  collect: [id('loanId'), body('accountId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(), day('date')],
  waive: [id('loanId'), body('reason').isString().trim().notEmpty().withMessage('Write why the fine is waived').isLength({ max: 255 })],
  summary: [query('from').optional({ values: 'falsy' }).isISO8601(), query('to').optional({ values: 'falsy' }).isISO8601()],
};
