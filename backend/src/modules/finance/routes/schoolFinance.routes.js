const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/finance.validator');
const c = require('../controllers/finance.controller');

// Mounted at /finance: the whole school (every campus). No campus in the URL, so only global
// roles (Super Admin, School Admin) have the permission here.
const router = Router();
router.get('/profit-loss', authenticate, loadAbility, ...v.range, validate, requirePermission('read', 'FinanceReports'), c.schoolProfitLoss);
router.get('/dashboard', authenticate, loadAbility, requirePermission('read', 'FinanceReports'), c.schoolDashboard);

// Every campus together (read only): accounts, day book, expenses, salaries, advances, payrolls.
const g = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];
router.get('/accounts', ...g('read', 'FinanceAccount'), c.allAccounts);
router.get('/day-book', ...g('read', 'FinanceAccount', v.dayBook), c.allDayBook);
router.get('/expenses', ...g('read', 'Expense', v.listExpenses), c.allExpenses);
router.get('/expense-categories', ...g('read', 'Expense'), c.categories); // school-wide anyway
router.get('/staff-pay', ...g('read', 'SalaryStructure'), c.allStaffPay);
router.get('/advances', ...g('read', 'StaffAdvance', v.listAdvances), c.allAdvances);
router.get('/payroll-runs', ...g('read', 'Payroll'), c.allRuns);

module.exports = router;
