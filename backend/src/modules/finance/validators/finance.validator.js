const { body, param, query } = require('express-validator');

const id = (name) => param(name).isInt({ min: 1 }).toInt();
const day = (name, where = body) => where(name).isISO8601().withMessage(`${name} must be a date`).customSanitizer((v) => String(v).slice(0, 10));
const amount = (name) => body(name).isFloat({ min: 0.01, max: 99999999 }).withMessage('Enter an amount more than 0').toFloat();
const text = (name, max) => body(name).optional({ nullable: true }).isString().trim().isLength({ max });
const range = [
  day('from', query), day('to', query).custom((to, { req }) => {
    if (String(to) < String(req.query.from)) throw new Error('"To" must be on or after "From"');
    return true;
  }),
];
const lines = (name) => [
  body(name).optional().isArray({ max: 20 }),
  body(`${name}.*.name`).optional().isString().trim().isLength({ max: 60 }),
  body(`${name}.*.amount`).optional().isFloat({ min: 0, max: 99999999 }),
];

module.exports = {
  // accounts / ledger
  createAccount: [
    body('name').isString().trim().notEmpty().withMessage('Name the account').isLength({ max: 120 }),
    body('type').isIn(['cash', 'bank']).withMessage('Cash or bank'),
    text('bankName', 120), text('accountNo', 60),
    body('openingBalance').optional({ values: 'falsy' }).isFloat({ min: -99999999, max: 99999999 }).toFloat(),
    day('openingDate').optional(),
    body('isDefault').optional().isBoolean().toBoolean(),
    body('onChallan').optional().isBoolean().toBoolean(),
    body('shared').optional().isBoolean().toBoolean(), // a bank account for all campuses
  ],
  updateAccount: [
    id('accountId'),
    body('name').optional().isString().trim().notEmpty().isLength({ max: 120 }),
    text('bankName', 120), text('accountNo', 60),
    body('openingBalance').optional().isFloat({ min: -99999999, max: 99999999 }).toFloat(),
    day('openingDate').optional(),
    body('isDefault').optional().isBoolean().toBoolean(),
    body('onChallan').optional().isBoolean().toBoolean(),
    body('isActive').optional().isBoolean().toBoolean(),
  ],
  dayBook: [...range, query('accountId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt()],
  income: [
    body('accountId').isInt({ min: 1 }).withMessage('Choose the account').toInt(),
    day('date'), amount('amount'),
    body('category').isString().trim().notEmpty().withMessage('What is this income for?').isLength({ max: 100 }),
    text('description', 255), text('referenceNo', 100),
  ],
  transfer: [
    body('fromAccountId').isInt({ min: 1 }).toInt(), body('toAccountId').isInt({ min: 1 }).toInt(),
    day('date'), amount('amount'), text('description', 255), text('referenceNo', 100),
  ],
  voidTxn: [id('txnId'), body('reason').isString().trim().notEmpty().withMessage('Give the reason').isLength({ max: 255 })],

  // expenses
  category: [body('name').isString().trim().notEmpty().withMessage('Name the category').isLength({ max: 100 })],
  updateCategory: [id('categoryId'), body('name').optional().isString().trim().notEmpty().isLength({ max: 100 }), body('isActive').optional().isBoolean().toBoolean()],
  listExpenses: [
    query('from').optional().isISO8601(), query('to').optional().isISO8601(),
    query('status').optional().isIn(['pending', 'approved', 'rejected', 'cancelled']),
    query('categoryId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  ],
  createExpense: [
    body('categoryId').isInt({ min: 1 }).withMessage('Choose the category').toInt(),
    body('accountId').isInt({ min: 1 }).withMessage('Choose the account paid from').toInt(),
    day('date'), amount('amount'),
    text('paidTo', 150), text('description', 255), text('referenceNo', 100),
    body('isShared').optional().isBoolean().toBoolean(),
    body('approveNow').optional().isBoolean().toBoolean(),
  ],
  expenseId: [id('expenseId')],
  closeExpense: [id('expenseId'), body('reason').isString().trim().notEmpty().withMessage('Give the reason').isLength({ max: 255 })],

  // payroll
  staffId: [id('staffId')],
  setSalary: [
    id('staffId'), day('effectiveFrom'),
    body('basic').isFloat({ min: 1, max: 99999999 }).withMessage('Enter the basic pay').toFloat(),
    ...lines('allowances'), ...lines('deductions'), text('note', 255),
  ],
  listAdvances: [query('status').optional().isIn(['open', 'closed', 'cancelled'])],
  giveAdvance: [
    body('staffId').isInt({ min: 1 }).withMessage('Choose the staff member').toInt(),
    body('accountId').isInt({ min: 1 }).withMessage('Choose the account paid from').toInt(),
    day('givenDate'), amount('amount'), amount('installment'), text('note', 255),
  ],
  cancelAdvance: [id('advanceId'), body('reason').isString().trim().notEmpty().withMessage('Give the reason').isLength({ max: 255 })],
  createRun: [body('month').isInt({ min: 1, max: 12 }).toInt(), body('year').isInt({ min: 2000, max: 2100 }).toInt()],
  runId: [id('runId')],
  payRun: [id('runId'), body('accountId').isInt({ min: 1 }).withMessage('Choose the account paid from').toInt(), day('paidDate').optional()],
  updatePayslip: [
    id('payslipId'),
    body('bonus').optional().isFloat({ min: 0, max: 99999999 }).toFloat(),
    body('unpaidDays').optional().isFloat({ min: 0, max: 31 }).toFloat(),
    body('advanceRecovery').optional().isFloat({ min: 0, max: 99999999 }).toFloat(),
    ...lines('allowances'), ...lines('deductions'), text('note', 255),
  ],

  // reports
  range,
};
