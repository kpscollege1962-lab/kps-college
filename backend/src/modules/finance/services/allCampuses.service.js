const { Campus } = require('../../../models');
const ledger = require('./ledger.service');
const expenses = require('./expenses.service');
const payroll = require('./payroll.service');
const { money } = require('../../fees/utils/feeMath');

// Accounts / finance of the whole school (Super Admin, School Admin): each campus's list, merged,
// every row tagged with its campus. Read only: adding or changing is done on one campus.

const campuses = () => Campus.findAll({ where: { is_active: true }, attributes: ['id', 'name'], order: [['id', 'ASC']] });
const tag = (c) => (row) => ({ ...row, campusId: c.id, campusName: c.name });

// each campus's own accounts, then the bank accounts for all campuses once ("All campuses")
const allAccounts = async () => {
  const list = await campuses();
  const out = [];
  for (const c of list) out.push(...(await ledger.listAccounts({ campusId: c.id, ownOnly: true })).map(tag(c)));
  const shared = (await ledger.listAccounts({ campusIds: [], ownOnly: false })).filter((a) => a.shared);
  out.push(...shared.map((a) => ({ ...a, campusId: null, campusName: 'All campuses' })));
  return out;
};

// One day book for every account of every campus: openings added, entries by date, a running
// balance over all of them.
const allDayBook = async ({ from, to }) => {
  const list = await campuses();
  let opening = 0;
  const entries = [];
  for (const c of list) {
    const d = await ledger.dayBook({ campusId: c.id, from, to });
    opening = money(opening + d.opening);
    entries.push(...d.entries.map(tag(c)));
  }
  // each campus counted its own rows on the bank accounts for all campuses: add their opening balances once
  const shared = (await ledger.listAccounts({ campusIds: [] })).filter((a) => a.shared);
  opening = money(opening + shared.reduce((s, a) => s + a.openingBalance, 0));
  entries.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.id - b.id);
  let balance = opening;
  let totalIn = 0;
  let totalOut = 0;
  for (const e of entries) {
    if (e.voided) { e.balance = null; continue; }
    balance = money(balance + (e.direction === 'in' ? e.amount : -e.amount));
    if (e.direction === 'in') totalIn = money(totalIn + e.amount); else totalOut = money(totalOut + e.amount);
    e.balance = balance;
    e.canVoid = false;
  }
  return { from, to, opening, totalIn, totalOut, closing: balance, entries };
};

const allExpenses = async (q) => {
  const list = await campuses();
  const rows = [];
  for (const c of list) rows.push(...(await expenses.listExpenses({ campusId: c.id, ...q })).expenses.map(tag(c)));
  rows.sort((a, b) => String(b.date ?? b.expenseDate ?? '').localeCompare(String(a.date ?? a.expenseDate ?? '')));
  const approved = rows.filter((e) => e.status === 'approved');
  const byCategory = new Map();
  for (const e of approved) byCategory.set(e.categoryName, money((byCategory.get(e.categoryName) ?? 0) + e.amount));
  return {
    expenses: rows,
    totals: {
      approved: money(approved.reduce((s, e) => s + e.amount, 0)),
      pending: money(rows.filter((e) => e.status === 'pending').reduce((s, e) => s + e.amount, 0)),
      pendingCount: rows.filter((e) => e.status === 'pending').length,
      byCategory: [...byCategory].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
    },
  };
};

const each = (fn) => async (q = {}) => {
  const list = await campuses();
  const rows = [];
  for (const c of list) rows.push(...(await fn({ campusId: c.id, ...q })).map(tag(c)));
  return rows;
};

module.exports = {
  allAccounts,
  allDayBook,
  allExpenses,
  allStaffPay: each(payroll.listStaffPay),
  allAdvances: each(payroll.listAdvances),
  allRuns: each(payroll.listRuns),
};
