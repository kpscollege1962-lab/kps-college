const crypto = require('crypto');
const { Op, fn, col, literal } = require('sequelize');
const { FinanceAccount, FinanceTransaction, User, Campus, sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money } = require('../../fees/utils/feeMath');
const { localToday } = require('../../rota/utils/localDate');

// ── The money ledger ─────────────────────────────────────────────────────────────
// Balance of an account = opening balance + money in - money out (non-voided rows).
// Every module that moves money writes here (fees, other income, expenses, salaries, advances,
// transfers); rows are never deleted, only voided with who / when / why.

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || null : null);

const SOURCE_LABELS = {
  fee_payment: 'Fee received', other_income: 'Other income', expense: 'Expense', salary: 'Salary',
  advance: 'Staff advance', transfer: 'Transfer', adjustment: 'Adjustment',
};

// Accounts a campus may use: its own and the bank accounts for all campuses (campus_id NULL).
const usable = (campusId) => ({ [Op.or]: [{ campus_id: campusId }, { campus_id: null }] });
const ownFirst = [literal('campus_id IS NULL'), 'ASC'];

// Sum of in - out per account, optionally only rows dated before `before` (exclusive) and only the
// rows of one campus (`campusId`: a shared account's part of that campus).
const netByAccount = async (accountIds, { before, campusId, transaction } = {}) => {
  if (!accountIds.length) return new Map();
  const where = { account_id: { [Op.in]: accountIds }, voided_at: null };
  if (before) where.txn_date = { [Op.lt]: before };
  if (campusId) where.campus_id = campusId;
  const rows = await FinanceTransaction.findAll({
    attributes: ['account_id', 'direction', [fn('SUM', col('amount')), 'total']],
    where, group: ['account_id', 'direction'], raw: true, transaction,
  });
  const map = new Map();
  for (const r of rows) {
    const v = money(r.total) * (r.direction === 'in' ? 1 : -1);
    map.set(r.account_id, money((map.get(r.account_id) ?? 0) + v));
  }
  return map;
};

const accountDto = (a, net = 0) => ({
  id: a.id,
  campusId: a.campus_id,
  shared: a.campus_id === null, // a bank account for all campuses
  name: a.name,
  type: a.type,
  bankName: a.bank_name,
  accountNo: a.account_no,
  openingBalance: money(a.opening_balance),
  openingDate: a.opening_date,
  isDefault: Boolean(a.is_default),
  onChallan: Boolean(a.on_challan),
  isActive: Boolean(a.is_active),
  balance: money(money(a.opening_balance) + net),
});

// The campus's accounts and (unless ownOnly) the bank accounts for all campuses, listed last.
const listAccounts = async ({ campusId, campusIds, ownOnly = false }) => {
  const ids = campusIds ?? [campusId];
  const where = ownOnly ? { campus_id: { [Op.in]: ids } } : { [Op.or]: [{ campus_id: { [Op.in]: ids } }, { campus_id: null }] };
  const accounts = await FinanceAccount.findAll({
    where,
    order: [ownFirst, ['campus_id', 'ASC'], ['is_active', 'DESC'], ['type', 'ASC'], ['is_default', 'DESC'], ['name', 'ASC']],
  });
  const net = await netByAccount(accounts.map((a) => a.id));
  return accounts.map((a) => accountDto(a, net.get(a.id) ?? 0));
};

const findAccount = async (campusId, accountId, transaction) => {
  const a = await FinanceAccount.findOne({ where: { id: accountId, ...usable(campusId) }, transaction });
  if (!a) throw new ApiError(422, 'That account does not belong to this campus');
  if (!a.is_active) throw new ApiError(422, `${a.name} is switched off`);
  return a;
};

// The campus's default account of a type (its own first; a bank account for all campuses when the
// campus has none of its own). A campus always has a cash account: created if missing.
const defaultAccount = async (campusId, type, transaction) => {
  const found = await FinanceAccount.findOne({
    where: { ...usable(campusId), type, is_active: true },
    order: [ownFirst, ['is_default', 'DESC'], ['id', 'ASC']],
    transaction,
  });
  if (found || type !== 'cash') return found;
  return FinanceAccount.create({
    campus_id: campusId, name: 'Cash in hand', type: 'cash', opening_balance: 0, opening_date: localToday(), is_default: true,
  }, { transaction });
};

// shared = a bank account for all campuses (Super Admin / School Admin only: `canShare`). It is
// never a campus's "default" (each campus keeps its own default); it is used when chosen, or when a
// campus has no bank account of its own.
const createAccount = async ({ campusId, name, type, bankName, accountNo, openingBalance, openingDate, isDefault, onChallan, shared = false, canShare = false }) =>
  sequelize.transaction(async (transaction) => {
    if (shared && !canShare) throw new ApiError(403, 'Only the Super Admin or School Admin can add an account for all campuses');
    if (shared && type !== 'bank') throw new ApiError(422, 'Only a bank account can be for all campuses (cash is kept at each campus)');
    if (shared) isDefault = false;
    if (isDefault) await FinanceAccount.update({ is_default: false }, { where: { campus_id: campusId, type }, transaction });
    const a = await FinanceAccount.create({
      campus_id: shared ? null : campusId, name: name.trim(), type, bank_name: bankName?.trim() || null, account_no: accountNo?.trim() || null,
      opening_balance: money(openingBalance), opening_date: openingDate || localToday(), is_default: Boolean(isDefault),
      on_challan: type === 'bank' && Boolean(onChallan),
    }, { transaction });
    return accountDto(a);
  });

const updateAccount = async ({ campusId, accountId, data, canShare = false }) => sequelize.transaction(async (transaction) => {
  const a = await FinanceAccount.findOne({ where: { id: accountId, ...usable(campusId) }, transaction });
  if (!a) throw new ApiError(404, 'Account not found');
  if (a.campus_id === null) {
    if (!canShare) throw new ApiError(403, 'This bank account is for all campuses: only the Super Admin or School Admin can change it');
    data = { ...data, isDefault: undefined };
  }
  if (data.isDefault) await FinanceAccount.update({ is_default: false }, { where: { campus_id: campusId, type: a.type }, transaction });
  await a.update({
    ...(data.name !== undefined && { name: data.name.trim() }),
    ...(data.bankName !== undefined && { bank_name: data.bankName?.trim() || null }),
    ...(data.accountNo !== undefined && { account_no: data.accountNo?.trim() || null }),
    ...(data.openingBalance !== undefined && { opening_balance: money(data.openingBalance) }),
    ...(data.openingDate !== undefined && { opening_date: data.openingDate }),
    ...(data.isDefault !== undefined && { is_default: Boolean(data.isDefault) }),
    ...(data.isActive !== undefined && { is_active: Boolean(data.isActive) }),
    ...(data.onChallan !== undefined && { on_challan: a.type === 'bank' && Boolean(data.onChallan) }),
  }, { transaction });
  const net = await netByAccount([a.id], { transaction });
  return accountDto(a, net.get(a.id) ?? 0);
});

// Write one ledger row (inside the caller's transaction).
const postTxn = ({ campusId, accountId, date, direction, amount, sourceType, sourceId = null, description = null,
  category = null, referenceNo = null, transferGroup = null, userId = null }, transaction) => {
  const amt = money(amount);
  if (amt <= 0) throw new ApiError(422, 'The amount must be more than 0');
  return FinanceTransaction.create({
    campus_id: campusId, account_id: accountId, txn_date: date || localToday(), direction, amount: amt,
    source_type: sourceType, source_id: sourceId, description, category, reference_no: referenceNo,
    transfer_group: transferGroup, created_by: userId,
  }, { transaction });
};

// Void the ledger rows of a source (a voided fee payment, a cancelled expense...).
const voidBySource = async (sourceType, sourceId, { userId, reason }, transaction) => {
  await FinanceTransaction.update(
    { voided_at: new Date(), voided_by: userId, void_reason: reason ?? null },
    { where: { source_type: sourceType, source_id: sourceId, voided_at: null }, transaction },
  );
};

// ── Other income and transfers (entered by hand) ─────────────────────────────────
const addOtherIncome = async ({ campusId, accountId, date, amount, category, description, referenceNo, userId }) =>
  sequelize.transaction(async (transaction) => {
    await findAccount(campusId, accountId, transaction);
    const row = await postTxn({
      campusId, accountId, date, direction: 'in', amount, sourceType: 'other_income',
      category: category?.trim() || 'Other income', description: description?.trim() || null, referenceNo: referenceNo?.trim() || null, userId,
    }, transaction);
    return row.id;
  });

const transfer = async ({ campusId, fromAccountId, toAccountId, date, amount, description, referenceNo, userId }) =>
  sequelize.transaction(async (transaction) => {
    if (fromAccountId === toAccountId) throw new ApiError(422, 'Choose two different accounts');
    const from = await findAccount(campusId, fromAccountId, transaction);
    const to = await findAccount(campusId, toAccountId, transaction);
    const group = crypto.randomUUID();
    const text = description?.trim() || `${from.name} → ${to.name}`;
    const common = { campusId, date, amount, sourceType: 'transfer', description: text, referenceNo: referenceNo?.trim() || null, transferGroup: group, userId };
    await postTxn({ ...common, accountId: from.id, direction: 'out' }, transaction);
    await postTxn({ ...common, accountId: to.id, direction: 'in' }, transaction);
    return group;
  });

// Only rows entered by hand here (other income, transfers) are voided directly; fee payments,
// expenses, salaries and advances are voided from their own screens.
const voidTxn = async ({ campusId, txnId, reason, userId }) => sequelize.transaction(async (transaction) => {
  const row = await FinanceTransaction.findOne({ where: { id: txnId, campus_id: campusId }, transaction });
  if (!row) throw new ApiError(404, 'Entry not found');
  if (row.voided_at) throw new ApiError(409, 'This entry is already voided');
  if (!['other_income', 'transfer', 'adjustment'].includes(row.source_type)) {
    throw new ApiError(409, `This is a ${SOURCE_LABELS[row.source_type].toLowerCase()}: undo it from its own screen`);
  }
  const where = row.transfer_group ? { transfer_group: row.transfer_group } : { id: row.id };
  await FinanceTransaction.update({ voided_at: new Date(), voided_by: userId, void_reason: reason }, { where, transaction });
});

// ── Day book / cash book ─────────────────────────────────────────────────────────
// Rows between two dates, with the opening balance before `from`, a running balance and totals.
//   accountId = one account: all its rows (a bank account for all campuses: every campus's rows,
//               each tagged with its campus).
//   no account = the campus's money: its own accounts, plus its own rows on the shared accounts.
const dayBook = async ({ campusId, accountId, from, to }) => {
  const accounts = await FinanceAccount.findAll({ where: { ...usable(campusId), ...(accountId ? { id: accountId } : {}) } });
  if (accountId && !accounts.length) throw new ApiError(404, 'Account not found');
  const one = Boolean(accountId);
  const own = one ? accounts : accounts.filter((a) => a.campus_id !== null);
  const shared = one ? [] : accounts.filter((a) => a.campus_id === null);
  const ownIds = own.map((a) => a.id);
  const sharedIds = shared.map((a) => a.id);
  const [beforeOwn, beforeShared] = await Promise.all([
    netByAccount(ownIds, { before: from }),
    netByAccount(sharedIds, { before: from, campusId }),
  ]);
  const opening = money(
    own.reduce((s, a) => s + money(a.opening_balance) + (beforeOwn.get(a.id) ?? 0), 0)
    + shared.reduce((s, a) => s + (beforeShared.get(a.id) ?? 0), 0),
  );

  const which = [];
  if (ownIds.length) which.push({ account_id: { [Op.in]: ownIds } });
  if (sharedIds.length) which.push({ account_id: { [Op.in]: sharedIds }, campus_id: campusId });
  const rows = which.length ? await FinanceTransaction.findAll({
    where: { [Op.or]: which, txn_date: { [Op.between]: [from, to] } },
    include: [
      { model: FinanceAccount, as: 'account', attributes: ['id', 'name', 'campus_id'] },
      { model: User, as: 'createdByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
      { model: User, as: 'voidedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
    ],
    order: [['txn_date', 'ASC'], ['id', 'ASC']],
  }) : [];
  // the campus of each row, shown on the rows of a bank account for all campuses
  const campusNames = rows.some((r) => r.account?.campus_id === null)
    ? new Map((await Campus.findAll({ attributes: ['id', 'name'] })).map((c) => [c.id, c.name])) : new Map();

  let balance = opening;
  let totalIn = 0;
  let totalOut = 0;
  const entries = rows.map((r) => {
    const amt = money(r.amount);
    const voided = Boolean(r.voided_at);
    if (!voided) {
      balance = money(balance + (r.direction === 'in' ? amt : -amt));
      if (r.direction === 'in') totalIn = money(totalIn + amt); else totalOut = money(totalOut + amt);
    }
    const sharedRow = r.account?.campus_id === null;
    return {
      id: r.id, date: r.txn_date, direction: r.direction, amount: amt,
      sourceType: r.source_type, sourceLabel: SOURCE_LABELS[r.source_type], sourceId: r.source_id,
      category: r.category, description: r.description, referenceNo: r.reference_no,
      accountId: r.account_id, accountName: r.account?.name ?? null,
      sharedAccount: sharedRow, rowCampusId: r.campus_id, rowCampusName: sharedRow ? campusNames.get(r.campus_id) ?? null : null,
      createdByName: userName(r.createdByUser),
      voided, voidReason: r.void_reason, voidedByName: userName(r.voidedByUser),
      // a row is voided on its own campus's screen
      canVoid: !voided && r.campus_id === campusId && ['other_income', 'transfer', 'adjustment'].includes(r.source_type),
      balance: voided ? null : balance,
    };
  });
  return { from, to, opening, totalIn, totalOut, closing: balance, entries };
};

module.exports = {
  SOURCE_LABELS, usable, netByAccount, listAccounts, findAccount, defaultAccount, createAccount, updateAccount,
  postTxn, voidBySource, addOtherIncome, transfer, voidTxn, dayBook, userName,
};
