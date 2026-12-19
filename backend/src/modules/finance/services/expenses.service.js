const { localToday } = require('../../rota/utils/localDate');
const { Op } = require('sequelize');
const { Expense, ExpenseCategory, FinanceAccount, User, sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { uploadBufferToCloudinary } = require('../../../utils/cloudinaryUpload');
const { money } = require('../../fees/utils/feeMath');
const { findAccount, postTxn, voidBySource, userName } = require('./ledger.service');

// Expenses: entered as `pending`; an approver (campus admin) approves -> the money leaves the
// account (ledger row out). Someone who may approve can approve while entering. Rejected /
// cancelled ones are kept; cancelling an approved one voids its ledger row.

const BILL_FOLDER = 'edusphere/expense-bills';
const BILL_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

// ── Categories ───────────────────────────────────────────────────────────────────
const listCategories = async () => (await ExpenseCategory.findAll({ order: [['is_active', 'DESC'], ['name', 'ASC']] }))
  .map((c) => ({ id: c.id, name: c.name, isActive: Boolean(c.is_active) }));

const createCategory = async (name) => {
  const clean = name.trim();
  if (await ExpenseCategory.findOne({ where: { name: clean } })) throw new ApiError(409, 'This category already exists');
  const c = await ExpenseCategory.create({ name: clean });
  return { id: c.id, name: c.name, isActive: true };
};

const updateCategory = async (id, { name, isActive }) => {
  const c = await ExpenseCategory.findByPk(id);
  if (!c) throw new ApiError(404, 'Category not found');
  if (name !== undefined) {
    const clash = await ExpenseCategory.findOne({ where: { name: name.trim(), id: { [Op.ne]: id } } });
    if (clash) throw new ApiError(409, 'Another category has this name');
  }
  await c.update({ ...(name !== undefined && { name: name.trim() }), ...(isActive !== undefined && { is_active: Boolean(isActive) }) });
  return { id: c.id, name: c.name, isActive: Boolean(c.is_active) };
};

// ── Expenses ─────────────────────────────────────────────────────────────────────
const includes = [
  { model: ExpenseCategory, as: 'category', attributes: ['id', 'name'] },
  { model: FinanceAccount, as: 'account', attributes: ['id', 'name', 'type'] },
  { model: User, as: 'createdByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
  { model: User, as: 'approvedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
  { model: User, as: 'closedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

const dto = (e) => ({
  id: e.id,
  campusId: e.campus_id,
  date: e.expense_date,
  amount: money(e.amount),
  categoryId: e.category_id,
  categoryName: e.category?.name ?? null,
  accountId: e.account_id,
  accountName: e.account?.name ?? null,
  paidTo: e.paid_to,
  description: e.description,
  referenceNo: e.reference_no,
  billUrl: e.bill_url,
  isShared: Boolean(e.is_shared),
  status: e.status,
  createdByName: userName(e.createdByUser),
  approvedByName: userName(e.approvedByUser),
  approvedAt: e.approved_at,
  closedByName: userName(e.closedByUser),
  closedReason: e.closed_reason,
  createdAt: e.createdAt,
});

const listExpenses = async ({ campusId, from, to, status, categoryId }) => {
  const where = { campus_id: campusId };
  if (from && to) where.expense_date = { [Op.between]: [from, to] };
  if (status) where.status = status;
  if (categoryId) where.category_id = categoryId;
  const rows = await Expense.findAll({ where, include: includes, order: [['expense_date', 'DESC'], ['id', 'DESC']] });
  const list = rows.map(dto);
  const approved = list.filter((e) => e.status === 'approved');
  const byCategory = new Map();
  for (const e of approved) byCategory.set(e.categoryName, money((byCategory.get(e.categoryName) ?? 0) + e.amount));
  return {
    expenses: list,
    totals: {
      approved: money(approved.reduce((s, e) => s + e.amount, 0)),
      pending: money(list.filter((e) => e.status === 'pending').reduce((s, e) => s + e.amount, 0)),
      pendingCount: list.filter((e) => e.status === 'pending').length,
      byCategory: [...byCategory].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount),
    },
  };
};

const getOne = async (campusId, id, transaction) => {
  const e = await Expense.findOne({ where: { id, campus_id: campusId }, include: includes, transaction });
  if (!e) throw new ApiError(404, 'Expense not found');
  return e;
};

const approveInside = async (e, userId, transaction, actor = null) => {
  await findAccount(e.campus_id, e.account_id, transaction);
  await postTxn({
    campusId: e.campus_id, accountId: e.account_id, date: e.expense_date, direction: 'out', amount: e.amount,
    sourceType: 'expense', sourceId: e.id,
    description: [e.paid_to, e.description].filter(Boolean).join(' · ') || null, referenceNo: e.reference_no, userId, actor,
  }, transaction);
  await e.update({ status: 'approved', approved_by: userId, approved_at: new Date() }, { transaction });
};

const createExpense = async ({ campusId, data, file, userId, approveNow, actor = null }) => {
  // the date of an expense is never in the future (the money leaves only when it is approved)
  if (data.date && String(data.date).slice(0, 10) > localToday()) throw new ApiError(422, 'The date cannot be in the future');
  const category = await ExpenseCategory.findByPk(data.categoryId);
  if (!category || !category.is_active) throw new ApiError(422, 'Choose an active category');
  let billUrl = null;
  if (file) {
    if (!BILL_TYPES.includes(file.mimetype)) throw new ApiError(422, 'The bill must be a photo (JPG, PNG, WebP) or a PDF');
    billUrl = (await uploadBufferToCloudinary(file.buffer, BILL_FOLDER)).secure_url;
  }
  const id = await sequelize.transaction(async (transaction) => {
    await findAccount(campusId, data.accountId, transaction);
    const e = await Expense.create({
      campus_id: campusId, category_id: data.categoryId, account_id: data.accountId,
      expense_date: data.date, amount: money(data.amount), paid_to: data.paidTo?.trim() || null,
      description: data.description?.trim() || null, reference_no: data.referenceNo?.trim() || null,
      bill_url: billUrl, is_shared: Boolean(data.isShared), status: 'pending', created_by: userId,
    }, { transaction });
    if (approveNow) await approveInside(e, userId, transaction, actor);
    return e.id;
  });
  return dto(await getOne(campusId, id));
};

const approveExpense = async ({ campusId, id, userId, actor = null }) => {
  await sequelize.transaction(async (transaction) => {
    const e = await Expense.findOne({ where: { id, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!e) throw new ApiError(404, 'Expense not found');
    if (e.status !== 'pending') throw new ApiError(409, `This expense is already ${e.status}`);
    await approveInside(e, userId, transaction, actor);
  });
  return dto(await getOne(campusId, id));
};

// reject (pending) or cancel (approved: its money comes back to the account).
const closeExpense = async ({ campusId, id, userId, reason, action }) => {
  await sequelize.transaction(async (transaction) => {
    const e = await Expense.findOne({ where: { id, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
    if (!e) throw new ApiError(404, 'Expense not found');
    if (action === 'reject' && e.status !== 'pending') throw new ApiError(409, 'Only a pending expense can be rejected');
    if (action === 'cancel' && e.status !== 'approved') throw new ApiError(409, 'Only an approved expense can be cancelled');
    if (action === 'cancel') await voidBySource('expense', e.id, { userId, reason }, transaction);
    await e.update({ status: action === 'reject' ? 'rejected' : 'cancelled', closed_by: userId, closed_reason: reason }, { transaction });
  });
  return dto(await getOne(campusId, id));
};

module.exports = {
  listCategories, createCategory, updateCategory, listExpenses, createExpense, approveExpense, closeExpense,
};
