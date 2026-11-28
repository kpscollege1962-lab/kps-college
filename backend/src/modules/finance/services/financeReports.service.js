const { Op, fn, col } = require('sequelize');
const {
  Campus, FinanceTransaction, Expense, ExpenseCategory, PayrollRun, Payslip, FeeChallan, FeePayment,
  Enrollment, Student, StaffAdvance,
} = require('../../../models');
const { money, OPEN, periodLabel } = require('../../fees/utils/feeMath');
const { localToday } = require('../../rota/utils/localDate');
const { listAccounts } = require('./ledger.service');

// ── Profit & loss (cash basis) ───────────────────────────────────────────────────
// Income: fees received + other income (ledger, by date received).
// Costs: approved expenses (by expense date) — the campus's own, and shared school costs apart —
// and salaries of payrolls paid in the period (net pay + advance recovered = what the school bore).
// Staff advances are not costs (they come back from salaries); they are shown apart.

const sumLedger = async (campusIds, from, to, where) => {
  const rows = await FinanceTransaction.findAll({
    attributes: ['campus_id', 'category', [fn('SUM', col('amount')), 'total']],
    where: { campus_id: { [Op.in]: campusIds }, voided_at: null, txn_date: { [Op.between]: [from, to] }, ...where },
    group: ['campus_id', 'category'], raw: true,
  });
  return rows.map((r) => ({ campusId: r.campus_id, category: r.category, total: money(r.total) }));
};

const profitLoss = async ({ campusIds, from, to }) => {
  const campuses = await Campus.findAll({ where: { id: { [Op.in]: campusIds } }, attributes: ['id', 'name'], order: [['id', 'ASC']] });
  const [fees, other, advances, expenses, runs] = await Promise.all([
    sumLedger(campusIds, from, to, { source_type: 'fee_payment', direction: 'in' }),
    sumLedger(campusIds, from, to, { source_type: 'other_income', direction: 'in' }),
    sumLedger(campusIds, from, to, { source_type: 'advance', direction: 'out' }),
    Expense.findAll({
      attributes: ['campus_id', 'is_shared', 'category_id', [fn('SUM', col('amount')), 'total']],
      where: { campus_id: { [Op.in]: campusIds }, status: 'approved', expense_date: { [Op.between]: [from, to] } },
      include: [{ model: ExpenseCategory, as: 'category', attributes: ['name'] }],
      group: ['campus_id', 'is_shared', 'category_id', 'category.id', 'category.name'],
    }),
    PayrollRun.findAll({
      where: { campus_id: { [Op.in]: campusIds }, status: 'paid', paid_date: { [Op.between]: [from, to] } },
      include: [{ model: Payslip, as: 'payslips', attributes: ['net', 'advance_recovery'] }],
    }),
  ]);

  const build = (ids) => {
    const inIds = (r) => ids.includes(r.campusId);
    const feeTotal = money(fees.filter(inIds).reduce((s, r) => s + r.total, 0));
    const otherMap = new Map();
    for (const r of other.filter(inIds)) otherMap.set(r.category || 'Other income', money((otherMap.get(r.category || 'Other income') ?? 0) + r.total));
    const otherIncome = [...otherMap].map(([name, amount]) => ({ name, amount }));
    const income = money(feeTotal + otherIncome.reduce((s, r) => s + r.amount, 0));

    const exp = (shared) => {
      const m = new Map();
      for (const e of expenses.filter((x) => ids.includes(x.campus_id) && Boolean(x.is_shared) === shared)) {
        const name = e.category?.name ?? 'Other';
        m.set(name, money((m.get(name) ?? 0) + money(e.get('total'))));
      }
      return [...m].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
    };
    const ownExpenses = exp(false);
    const sharedExpenses = exp(true);
    const salaryRuns = runs.filter((r) => ids.includes(r.campus_id));
    const salaries = money(salaryRuns.reduce((s, r) => s + r.payslips.reduce((t, p) => t + money(p.net) + money(p.advance_recovery), 0), 0));
    const own = money(ownExpenses.reduce((s, r) => s + r.amount, 0));
    const shared = money(sharedExpenses.reduce((s, r) => s + r.amount, 0));
    const costs = money(own + salaries);
    return {
      income: { fees: feeTotal, other: otherIncome, total: income },
      costs: {
        salaries, salaryRuns: salaryRuns.map((r) => periodLabel(r.month, r.year)),
        expenses: ownExpenses, expensesTotal: own, total: costs,
      },
      profitBeforeShared: money(income - costs),
      sharedCosts: { expenses: sharedExpenses, total: shared },
      profit: money(income - costs - shared),
      advancesGiven: money(advances.filter(inIds).reduce((s, r) => s + r.total, 0)),
    };
  };

  return {
    from, to,
    ...build(campusIds),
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
    const pl = await profitLoss({ campusIds, from, to });
    out.push({
      month: d.getMonth() + 1, year: d.getFullYear(), period: periodLabel(d.getMonth() + 1, d.getFullYear()),
      income: pl.income.total, costs: money(pl.costs.total + pl.sharedCosts.total), profit: pl.profit,
    });
  }
  return out;
};

// ── Dashboard ────────────────────────────────────────────────────────────────────
const dashboard = async ({ campusIds }) => {
  const today = localToday();
  const [y, m] = today.split('-').map(Number);
  const { from, to } = monthRange(y, m);

  const [todayFees, month, accounts, open, pendingExpenses, recent, advancesOpen, last6] = await Promise.all([
    FinanceTransaction.sum('amount', { where: { campus_id: { [Op.in]: campusIds }, source_type: 'fee_payment', direction: 'in', voided_at: null, txn_date: today } }),
    profitLoss({ campusIds, from, to }),
    listAccounts({ campusIds }),
    FeeChallan.findAll({ where: { campus_id: { [Op.in]: campusIds }, status: { [Op.in]: OPEN } }, attributes: ['total_amount', 'paid_amount', 'due_date', 'enrollment_id'] }),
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
      overdueStudents: new Set(overdue.map((c) => c.enrollment_id)).size,
      overdueAmount: money(overdue.reduce((s, c) => s + money(c.total_amount) - money(c.paid_amount), 0)),
    },
    pendingExpenses,
    advancesOwed: money(advancesOpen.reduce((s, a) => s + money(a.amount) - money(a.recovered), 0)),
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
