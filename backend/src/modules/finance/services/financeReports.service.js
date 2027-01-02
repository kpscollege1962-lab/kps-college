const { Op, fn, col, literal } = require('sequelize');
const {
  Campus, FinanceTransaction, Expense, ExpenseCategory, PayrollRun, Payslip, FeeChallan, FeePayment,
  Enrollment, Student, StaffAdvance,
} = require('../../../models');
const { money, OPEN, periodLabel } = require('../../fees/utils/feeMath');
const { localToday } = require('../../rota/utils/localDate');
const { listAccounts } = require('./ledger.service');

// ── Profit & loss (cash basis), read ONLY from the cash book (finance_transactions) ──────────
// Every figure is the sum of non-voided ledger rows of the period, so the report always agrees with
// the accounts (Cash & bank, day book):
//   Income : fees received (fee_payment in) + other income (other_income in, by category)
//   Costs  : expenses paid (expense out; category and "shared school cost" from the expense)
//            + salaries paid (salary out) + advances recovered from salaries (non-cash: payslips of
//            payrolls paid in the period; the cash left when the advance was given)
//   Apart  : staff advances given (advance out: they come back), transfers between accounts
// `accounts`: each account's opening, money in, money out and closing for the period, and `check`:
// money in / out of the period by kind = the report's figures (nothing is left out).

const ledgerRows = (campusIds, from, to, where) => FinanceTransaction.findAll({
  attributes: ['id', 'campus_id', 'category', 'source_type', 'source_id', 'direction', 'amount'],
  where: { campus_id: { [Op.in]: campusIds }, voided_at: null, txn_date: { [Op.between]: [from, to] }, ...where },
  raw: true,
});

// each account: opening at `from`, in / out during the period, closing (campusShare: a campus user
// sees only its own part of a bank account for all campuses)
const accountMovements = async ({ campusIds, from, to, campusShare }) => {
  const accounts = await listAccounts({ campusIds, campusShare });
  const share = campusShare && campusIds.length === 1;
  const out = [];
  for (const a of accounts) {
    const shared = a.shared;
    const campusFilter = share && shared ? { campus_id: campusIds[0] } : {};
    const rows = await FinanceTransaction.findAll({
      attributes: ['direction', [fn('SUM', col('amount')), 'total'], [literal(`txn_date < ${FinanceTransaction.sequelize.escape(from)}`), 'before']],
      where: { account_id: a.id, voided_at: null, txn_date: { [Op.lte]: to }, ...campusFilter },
      group: ['direction', 'before'], raw: true,
    });
    let before = 0; let moneyIn = 0; let moneyOut = 0;
    for (const r of rows) {
      const v = money(r.total);
      if (Number(r.before)) before = money(before + (r.direction === 'in' ? v : -v));
      else if (r.direction === 'in') moneyIn = money(moneyIn + v);
      else moneyOut = money(moneyOut + v);
    }
    const opening = money((share && shared ? 0 : a.openingBalance) + before);
    out.push({
      id: a.id, name: a.name, type: a.type, bankName: a.bankName, accountNo: a.accountNo, shared, campusShare: Boolean(a.campusShare),
      isActive: a.isActive, opening, moneyIn, moneyOut, closing: money(opening + moneyIn - moneyOut),
    });
  }
  return out;
};

const profitLoss = async ({ campusIds, from, to, campusShare = false, withAccounts = true }) => {
  const campuses = await Campus.findAll({ where: { id: { [Op.in]: campusIds } }, attributes: ['id', 'name'], order: [['id', 'ASC']] });
  const [rows, runs, accounts] = await Promise.all([
    ledgerRows(campusIds, from, to, {}),
    PayrollRun.findAll({
      where: { campus_id: { [Op.in]: campusIds }, status: 'paid', paid_date: { [Op.between]: [from, to] } },
      include: [{ model: Payslip, as: 'payslips', attributes: ['net', 'advance_recovery'] }],
    }),
    withAccounts ? accountMovements({ campusIds, from, to, campusShare }) : null,
  ]);
  const expenseIds = rows.filter((r) => r.source_type === 'expense').map((r) => r.source_id).filter(Boolean);
  const expenseInfo = new Map((expenseIds.length ? await Expense.findAll({
    where: { id: { [Op.in]: expenseIds } }, attributes: ['id', 'is_shared'],
    include: [{ model: ExpenseCategory, as: 'category', attributes: ['name'] }],
  }) : []).map((e) => [e.id, { shared: Boolean(e.is_shared), category: e.category?.name ?? 'Other' }]));

  const build = (ids) => {
    const mine = rows.filter((r) => ids.includes(r.campus_id));
    const sum = (list) => money(list.reduce((t, r) => t + money(r.amount), 0));
    const of = (type, dir) => mine.filter((r) => r.source_type === type && r.direction === dir);
    const groupBy = (list, keyOf) => {
      const m = new Map();
      for (const r of list) m.set(keyOf(r), money((m.get(keyOf(r)) ?? 0) + money(r.amount)));
      return [...m].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
    };
    const feeTotal = sum(of('fee_payment', 'in'));
    const otherIncome = groupBy(of('other_income', 'in'), (r) => r.category || 'Other income');
    const income = money(feeTotal + otherIncome.reduce((t, r) => t + r.amount, 0));

    const expenseRows = of('expense', 'out');
    const ownExpenses = groupBy(expenseRows.filter((r) => !expenseInfo.get(r.source_id)?.shared), (r) => expenseInfo.get(r.source_id)?.category ?? 'Other');
    const sharedExpenses = groupBy(expenseRows.filter((r) => expenseInfo.get(r.source_id)?.shared), (r) => expenseInfo.get(r.source_id)?.category ?? 'Other');
    const salaryRuns = runs.filter((r) => ids.includes(r.campus_id));
    const salariesPaid = sum(of('salary', 'out'));
    const advanceRecovered = money(salaryRuns.reduce((t, r) => t + r.payslips.reduce((x, p) => x + money(p.advance_recovery), 0), 0));
    const salaries = money(salariesPaid + advanceRecovered);
    const own = money(ownExpenses.reduce((t, r) => t + r.amount, 0));
    const shared = money(sharedExpenses.reduce((t, r) => t + r.amount, 0));
    const costs = money(own + salaries);
    const advancesGiven = sum(of('advance', 'out'));

    // the cash book of the period by kind: what the report counts, nothing left out
    const moneyIn = sum(mine.filter((r) => r.direction === 'in' && r.source_type !== 'transfer'));
    const moneyOut = sum(mine.filter((r) => r.direction === 'out' && r.source_type !== 'transfer'));
    const adjustmentsIn = sum(of('adjustment', 'in'));
    const adjustmentsOut = sum(of('adjustment', 'out'));
    const check = {
      moneyIn, moneyOut,
      transfersIn: sum(of('transfer', 'in')), transfersOut: sum(of('transfer', 'out')),
      adjustmentsIn, adjustmentsOut,
      // money in = income (+ adjustments); money out = expenses + salaries paid + advances given (+ adjustments)
      inMatches: money(income + adjustmentsIn) === moneyIn,
      outMatches: money(own + shared + salariesPaid + advancesGiven + adjustmentsOut) === moneyOut,
    };
    return {
      income: { fees: feeTotal, other: otherIncome, total: income },
      costs: {
        salaries, salariesPaid, advanceRecovered, salaryRuns: salaryRuns.map((r) => periodLabel(r.month, r.year)),
        expenses: ownExpenses, expensesTotal: own, total: costs,
      },
      profitBeforeShared: money(income - costs),
      sharedCosts: { expenses: sharedExpenses, total: shared },
      profit: money(income - costs - shared),
      advancesGiven,
      check,
    };
  };

  return {
    from, to,
    ...build(campusIds),
    ...(accounts ? { accounts } : {}),
    campuses: campuses.length > 1 ? campuses.map((c) => ({ campusId: c.id, name: c.name, ...build([c.id]) })) : undefined,
  };
};

// ── Month helpers ────────────────────────────────────────────────────────────────
const monthRange = (year, month) => {
  const last = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${String(last).padStart(2, '0')}` };
};

const trend = async ({ campusIds, months = 6 }) => {
  const [y, m] = localToday().split('-').map(Number);
  const out = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(y, m - 1 - i, 1);
    const { from, to } = monthRange(d.getFullYear(), d.getMonth() + 1);
    const pl = await profitLoss({ campusIds, from, to, withAccounts: false });
    out.push({
      month: d.getMonth() + 1, year: d.getFullYear(), period: periodLabel(d.getMonth() + 1, d.getFullYear()),
      income: pl.income.total, costs: money(pl.costs.total + pl.sharedCosts.total), profit: pl.profit,
    });
  }
  return out;
};

// ── Dashboard ────────────────────────────────────────────────────────────────────
const dashboard = async ({ campusIds, staffPay = true, campusShare = false }) => {
  const today = localToday();
  const [y, m] = today.split('-').map(Number);
  const { from, to } = monthRange(y, m);

  const [todayFees, month, accounts, open, pendingExpenses, recent, advancesOpen, last6] = await Promise.all([
    FinanceTransaction.sum('amount', { where: { campus_id: { [Op.in]: campusIds }, source_type: 'fee_payment', direction: 'in', voided_at: null, txn_date: today } }),
    profitLoss({ campusIds, from, to, withAccounts: false }),
    listAccounts({ campusIds, campusShare }),
    FeeChallan.findAll({ where: { campus_id: { [Op.in]: campusIds }, status: { [Op.in]: OPEN } }, attributes: ['total_amount', 'paid_amount', 'due_date', 'enrollment_id'], include: [{ model: Enrollment, as: 'enrollment', attributes: ['id', 'student_id'] }] }),
    Expense.count({ where: { campus_id: { [Op.in]: campusIds }, status: 'pending' } }),
    FeePayment.findAll({
      where: { voided_at: null },
      include: [{
        model: FeeChallan, as: 'challan', required: true, where: { campus_id: { [Op.in]: campusIds } }, attributes: ['id', 'month', 'year'],
        include: [{ model: Enrollment, as: 'enrollment', attributes: ['id'], include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] }] }],
      }],
      order: [['id', 'DESC']], limit: 8,
    }),
    StaffAdvance.findAll({ where: { campus_id: { [Op.in]: campusIds }, status: 'open' }, attributes: ['amount', 'recovered'] }),
    trend({ campusIds, months: 6 }),
  ]);

  const outstanding = money(open.reduce((s, c) => s + money(c.total_amount) - money(c.paid_amount), 0));
  const overdue = open.filter((c) => c.due_date < today);
  const active = accounts.filter((a) => a.isActive);
  return {
    today,
    period: periodLabel(m, y),
    collectedToday: money(todayFees ?? 0),
    month: {
      fees: month.income.fees,
      income: month.income.total,
      expenses: money(month.costs.expensesTotal + month.sharedCosts.total),
      salaries: month.costs.salaries,
      profit: month.profit,
    },
    fees: {
      outstanding,
      overdueStudents: new Set(overdue.map((c) => c.enrollment?.student_id ?? c.enrollment_id)).size,
      overdueAmount: money(overdue.reduce((s, c) => s + money(c.total_amount) - money(c.paid_amount), 0)),
    },
    pendingExpenses,
    // staff advances are staff accounts: null for someone who may not see them (Accountant)
    advancesOwed: !staffPay ? null : money(advancesOpen.reduce((s, a) => s + money(a.amount) - money(a.recovered), 0)),
    cash: money(active.filter((a) => a.type === 'cash').reduce((s, a) => s + a.balance, 0)),
    bank: money(active.filter((a) => a.type === 'bank').reduce((s, a) => s + a.balance, 0)),
    accounts: active,
    recentReceipts: recent.map((p) => ({
      id: p.id, receiptNo: p.receipt_no, amount: money(p.amount), date: p.payment_date, method: p.method,
      period: periodLabel(p.challan.month, p.challan.year), studentName: p.challan.enrollment?.student?.full_name ?? null,
      enrollmentId: p.challan.enrollment?.id ?? null, createdAt: p.createdAt,
    })),
    trend: last6,
  };
};

module.exports = { profitLoss, trend, dashboard, monthRange };
