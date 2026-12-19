const all = require('../services/allCampuses.service');
const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { Campus } = require('../../../models');
const ledger = require('../services/ledger.service');
const expenses = require('../services/expenses.service');
const payroll = require('../services/payroll.service');
const reports = require('../services/financeReports.service');
const { isGlobalUser } = require('../../../utils/globalRole');
const { moneyActor } = require('../../../utils/moneyActor');

const campusOf = (req) => parseInt(req.params.campusId);
const q = (req) => matchedData(req, { locations: ['query'] });
const b = (req) => matchedData(req, { locations: ['body'] });
const p = (req) => matchedData(req, { locations: ['params'] });
const ok = (res, message, data, status = 200) => res.status(status).json(ApiResponse.success(message, data));

module.exports = {
  // ── accounts / ledger
  accounts: async (req, res) => ok(res, 'Accounts', { accounts: await ledger.listAccounts({ campusId: campusOf(req), campusShare: !(await isGlobalUser(req.user.id)) }) }),
  // shared = a bank account for all campuses: only Super Admin / School Admin add or change one
  createAccount: async (req, res) => ok(res, 'Account added', { account: await ledger.createAccount({ campusId: campusOf(req), ...b(req), canShare: await isGlobalUser(req.user.id) }) }, 201),
  updateAccount: async (req, res) => ok(res, 'Account saved', { account: await ledger.updateAccount({ campusId: campusOf(req), accountId: p(req).accountId, data: b(req), canShare: await isGlobalUser(req.user.id) }) }),
  dayBook: async (req, res) => ok(res, 'Day book', await ledger.dayBook({ campusId: campusOf(req), ...q(req), staffPay: req.ability.can('read', 'Payroll'), wholeShared: await isGlobalUser(req.user.id) })),
  income: async (req, res) => {
    await ledger.addOtherIncome({ campusId: campusOf(req), ...b(req), userId: req.user.id, actor: await moneyActor(req) });
    ok(res, 'Income recorded', null, 201);
  },
  transfer: async (req, res) => {
    await ledger.transfer({ campusId: campusOf(req), ...b(req), userId: req.user.id, actor: await moneyActor(req) });
    ok(res, 'Transfer recorded', null, 201);
  },
  voidTxn: async (req, res) => {
    await ledger.voidTxn({ campusId: campusOf(req), txnId: p(req).txnId, reason: b(req).reason, userId: req.user.id });
    ok(res, 'Entry voided', null);
  },

  // ── expenses
  categories: async (req, res) => ok(res, 'Expense categories', { categories: await expenses.listCategories() }),
  createCategory: async (req, res) => ok(res, 'Category added', { category: await expenses.createCategory(b(req).name) }, 201),
  updateCategory: async (req, res) => ok(res, 'Category saved', { category: await expenses.updateCategory(p(req).categoryId, b(req)) }),
  expenses: async (req, res) => ok(res, 'Expenses', await expenses.listExpenses({ campusId: campusOf(req), ...q(req) })),
  createExpense: async (req, res) => {
    const data = b(req);
    const approveNow = Boolean(data.approveNow) && req.ability.can('approve', 'Expense');
    const expense = await expenses.createExpense({ campusId: campusOf(req), data, file: req.file, userId: req.user.id, approveNow, actor: await moneyActor(req) });
    ok(res, approveNow ? 'Expense saved and approved' : 'Expense saved: waiting for approval', { expense }, 201);
  },
  approveExpense: async (req, res) => ok(res, 'Expense approved', { expense: await expenses.approveExpense({ campusId: campusOf(req), id: p(req).expenseId, userId: req.user.id, actor: await moneyActor(req) }) }),
  rejectExpense: async (req, res) => ok(res, 'Expense rejected', { expense: await expenses.closeExpense({ campusId: campusOf(req), id: p(req).expenseId, userId: req.user.id, reason: b(req).reason, action: 'reject' }) }),
  cancelExpense: async (req, res) => ok(res, 'Expense cancelled', { expense: await expenses.closeExpense({ campusId: campusOf(req), id: p(req).expenseId, userId: req.user.id, reason: b(req).reason, action: 'cancel' }) }),

  // ── payroll
  staffPay: async (req, res) => ok(res, 'Staff pay', { staff: await payroll.listStaffPay({ campusId: campusOf(req) }) }),
  salaryHistory: async (req, res) => ok(res, 'Salary history', { history: await payroll.salaryHistory({ campusId: campusOf(req), staffId: p(req).staffId }) }),
  setSalary: async (req, res) => ok(res, 'Salary saved', { salary: await payroll.setSalary({ campusId: campusOf(req), ...p(req), ...b(req), userId: req.user.id }) }, 201),
  advances: async (req, res) => ok(res, 'Advances', { advances: await payroll.listAdvances({ campusId: campusOf(req), ...q(req) }) }),
  giveAdvance: async (req, res) => ok(res, 'Advance given', { advance: await payroll.giveAdvance({ campusId: campusOf(req), ...b(req), userId: req.user.id, actor: await moneyActor(req) }) }, 201),
  cancelAdvance: async (req, res) => {
    await payroll.cancelAdvance({ campusId: campusOf(req), id: p(req).advanceId, reason: b(req).reason, userId: req.user.id });
    ok(res, 'Advance cancelled', null);
  },
  runs: async (req, res) => ok(res, 'Payrolls', { runs: await payroll.listRuns({ campusId: campusOf(req) }) }),
  run: async (req, res) => ok(res, 'Payroll', { run: await payroll.getRun({ campusId: campusOf(req), id: p(req).runId }) }),
  createRun: async (req, res) => ok(res, 'Payroll made', { run: await payroll.createRun({ campusId: campusOf(req), ...b(req), userId: req.user.id }) }, 201),
  updatePayslip: async (req, res) => ok(res, 'Payslip saved', { run: await payroll.updatePayslip({ campusId: campusOf(req), id: p(req).payslipId, data: b(req) }) }),
  runAction: (action) => async (req, res) => {
    const run = await payroll.setRunStatus({ campusId: campusOf(req), id: p(req).runId, action, userId: req.user.id, ...b(req), actor: await moneyActor(req) });
    const msg = { approve: 'Payroll approved', reopen: 'Payroll back to draft', cancel: 'Payroll cancelled', pay: 'Salaries paid' }[action];
    ok(res, msg, { run });
  },
  // whole school (every campus), read only
  allAccounts: async (req, res) => ok(res, 'Accounts', { accounts: await all.allAccounts() }),
  allDayBook: async (req, res) => ok(res, 'Day book', await all.allDayBook(q(req))),
  allExpenses: async (req, res) => ok(res, 'Expenses', await all.allExpenses(q(req))),
  allStaffPay: async (req, res) => ok(res, 'Staff pay', { staff: await all.allStaffPay() }),
  allAdvances: async (req, res) => ok(res, 'Advances', { advances: await all.allAdvances(q(req)) }),
  allRuns: async (req, res) => ok(res, 'Payrolls', { runs: await all.allRuns() }),
  myPayslips: async (req, res) => ok(res, 'My payslips', await payroll.myPayslips(req.user.id)),

  // ── reports
  profitLoss: async (req, res) => ok(res, 'Profit and loss', await reports.profitLoss({ campusIds: [campusOf(req)], ...q(req), campusShare: !(await isGlobalUser(req.user.id)) })),
  dashboard: async (req, res) => ok(res, 'Finance dashboard', await reports.dashboard({ campusIds: [campusOf(req)], staffPay: req.ability.can('read', 'StaffAdvance'), campusShare: !(await isGlobalUser(req.user.id)) })),
  schoolProfitLoss: async (req, res) => {
    const campusIds = (await Campus.findAll({ attributes: ['id'] })).map((c) => c.id);
    ok(res, 'Profit and loss (all campuses)', await reports.profitLoss({ campusIds, ...q(req) }));
  },
  schoolDashboard: async (req, res) => {
    const campusIds = (await Campus.findAll({ attributes: ['id'] })).map((c) => c.id);
    ok(res, 'Finance dashboard (all campuses)', await reports.dashboard({ campusIds }));
  },
};
