const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const upload            = require('../../../middlewares/upload');
const v = require('../validators/finance.validator');
const c = require('../controllers/finance.controller');

// Mounted at /campuses/:campusId/finance
const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Cash / bank accounts and the ledger
router.get('/accounts', ...guard('read', 'FinanceAccount'), c.accounts);
router.post('/accounts', ...guard('create', 'FinanceAccount', v.createAccount), c.createAccount);
router.patch('/accounts/:accountId', ...guard('update', 'FinanceAccount', v.updateAccount), c.updateAccount);
router.get('/day-book', ...guard('read', 'FinanceAccount', v.dayBook), c.dayBook);
router.post('/income', ...guard('create', 'FinanceTransaction', v.income), c.income);
router.post('/transfers', ...guard('create', 'FinanceTransaction', v.transfer), c.transfer);
router.post('/transactions/:txnId/void', ...guard('void', 'FinanceTransaction', v.voidTxn), c.voidTxn);

// Expenses
router.get('/expense-categories', ...guard('read', 'Expense'), c.categories);
router.post('/expense-categories', ...guard('manage', 'ExpenseCategory', v.category), c.createCategory);
router.patch('/expense-categories/:categoryId', ...guard('manage', 'ExpenseCategory', v.updateCategory), c.updateCategory);
router.get('/expenses', ...guard('read', 'Expense', v.listExpenses), c.expenses);
// multipart (optional bill photo / PDF in `bill`): permission first, then the file, then the validators.
router.post('/expenses', authenticate, loadAbility, requirePermission('create', 'Expense'), upload.single('bill'), ...v.createExpense, validate, c.createExpense);
router.post('/expenses/:expenseId/approve', ...guard('approve', 'Expense', v.expenseId), c.approveExpense);
router.post('/expenses/:expenseId/reject', ...guard('approve', 'Expense', v.closeExpense), c.rejectExpense);
router.post('/expenses/:expenseId/cancel', ...guard('cancel', 'Expense', v.closeExpense), c.cancelExpense);

// Payroll
router.get('/staff-pay', ...guard('read', 'SalaryStructure'), c.staffPay);
router.get('/staff/:staffId/salary', ...guard('read', 'SalaryStructure', v.staffId), c.salaryHistory);
router.post('/staff/:staffId/salary', ...guard('create', 'SalaryStructure', v.setSalary), c.setSalary);
router.get('/advances', ...guard('read', 'StaffAdvance', v.listAdvances), c.advances);
router.post('/advances', ...guard('create', 'StaffAdvance', v.giveAdvance), c.giveAdvance);
router.post('/advances/:advanceId/cancel', ...guard('cancel', 'StaffAdvance', v.cancelAdvance), c.cancelAdvance);
router.get('/payroll-runs', ...guard('read', 'Payroll'), c.runs);
router.post('/payroll-runs', ...guard('create', 'Payroll', v.createRun), c.createRun);
router.get('/payroll-runs/:runId', ...guard('read', 'Payroll', v.runId), c.run);
router.patch('/payslips/:payslipId', ...guard('update', 'Payroll', v.updatePayslip), c.updatePayslip);
router.post('/payroll-runs/:runId/approve', ...guard('approve', 'Payroll', v.runId), c.runAction('approve'));
router.post('/payroll-runs/:runId/reopen', ...guard('approve', 'Payroll', v.runId), c.runAction('reopen'));
router.post('/payroll-runs/:runId/cancel', ...guard('cancel', 'Payroll', v.runId), c.runAction('cancel'));
router.post('/payroll-runs/:runId/pay', ...guard('pay', 'Payroll', v.payRun), c.runAction('pay'));

// Reports
router.get('/reports/profit-loss', ...guard('read', 'FinanceReports', v.range), c.profitLoss);
router.get('/reports/dashboard', ...guard('read', 'FinanceReports'), c.dashboard);

module.exports = router;
