const { FeeChallan, FeeChallanItem, FeePayment, FinanceAccount, sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, receiptNoFor, OPEN, statusFor, getFeeSettings, localToday } = require('../utils/feeMath');
const { applyFineIfDue, getChallanDetail } = require('./feeChallans.service');
const { defaultAccount, findAccount, postTxn, voidBySource, usable, checkEntryDate } = require('../../finance/services/ledger.service');

const lockOpenChallan = async (challanId, campusId, transaction) => {
  // Plain row lock (no join: MariaDB on the school's server has no FOR UPDATE OF).
  const challan = await FeeChallan.findOne({
    where: { id: challanId, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE,
  });
  if (!challan) throw new ApiError(404, 'Fee challan not found');
  if (challan.carried_to_challan_id) {
    challan.carriedTo = await FeeChallan.findByPk(challan.carried_to_challan_id, { attributes: ['id', 'challan_no'], transaction });
  }
  return challan;
};

// ── Receive a payment (full or part) ─────────────────────────────────────────────
// Only on an open challan. If it is overdue, the late fine is added first (unless waived).
// Every payment gets a receipt number RC-000123 and a ledger row into the cash / bank account,
// saved together with the challan (one transaction, challan row locked).
//
// The account (the fee goes into the account selected for it):
//   cash                 -> a CASH account of the challan's campus (default: its default cash)
//   bank / online / cheque -> a BANK account; when the challan carries the bank accounts printed on
//                         it (chosen at Generate challans) and one of them is still active, it must
//                         be one of those (default: the first); otherwise the campus's default bank
//   A chosen account of the wrong kind or not on the challan is refused (422).
const isCash = (method) => !method || method === 'cash';
const pickAccount = async ({ campusId, challan, method, accountId, transaction }) => {
  const cash = isCash(method);
  let printed = [];
  if (!cash && Array.isArray(challan.bank_accounts) && challan.bank_accounts.length) {
    const ids = challan.bank_accounts.map((b) => Number(b.accountId)).filter(Boolean);
    printed = ids.length ? await FinanceAccount.findAll({ where: { id: ids, ...usable(campusId), type: 'bank', is_active: true }, transaction }) : [];
    printed.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  }
  if (accountId) {
    const a = await findAccount(campusId, accountId, transaction);
    if (cash && a.type !== 'cash') throw new ApiError(422, `A cash payment goes into a cash account, not ${a.name}`);
    if (!cash && a.type !== 'bank') throw new ApiError(422, `A bank / online / cheque payment goes into a bank account, not ${a.name}`);
    if (printed.length && !printed.some((x) => x.id === a.id)) {
      throw new ApiError(422, `This challan was paid into the bank printed on it: ${printed.map((x) => x.name).join(' or ')}`);
    }
    return a;
  }
  if (cash) return defaultAccount(campusId, 'cash', transaction);
  if (printed.length) return printed[0];
  const bank = await defaultAccount(campusId, 'bank', transaction);
  if (!bank) throw new ApiError(422, 'This campus has no active bank account: add one in Cash & bank, or take the payment as cash');
  return bank;
};

// One payment inside the caller's transaction; returns the payment id.
const paymentInside = async ({ challanId, campusId, amount, paymentDate, method, referenceNo, receivedBy, notes, accountId, actor }, transaction) => {
  const settings = await getFeeSettings(campusId, transaction);
  const challan = await lockOpenChallan(challanId, campusId, transaction);
  if (challan.status === 'carried') {
    throw new ApiError(409, `This challan was carried into ${challan.carriedTo?.challan_no ?? 'a newer challan'}: take the payment on that one`);
  }
  if (challan.status === 'cancelled') throw new ApiError(409, `Challan ${challan.challan_no} is cancelled`);
  if (!OPEN.includes(challan.status)) throw new ApiError(409, `Challan ${challan.challan_no} is already paid`);

  challan.items = await FeeChallanItem.findAll({ where: { challan_id: challan.id }, transaction });
  await applyFineIfDue(challan, settings, transaction, localToday());

  const balance = money(money(challan.total_amount) - money(challan.paid_amount));
  const pay = money(amount);
  if (pay <= 0) throw new ApiError(422, 'Enter an amount');
  if (pay > balance) throw new ApiError(422, `The amount is more than the balance of ${challan.challan_no} (Rs ${balance})`);

  const account = await pickAccount({ campusId, challan, method, accountId, transaction });
  const day = checkEntryDate(paymentDate, actor);

  const payment = await FeePayment.create({
    challan_id: challan.id,
    account_id: account.id,
    amount: pay,
    payment_date: day,
    method: method || 'cash',
    reference_no: referenceNo || null,
    received_by: receivedBy,
    notes: notes || null,
  }, { transaction });
  await payment.update({ receipt_no: receiptNoFor(payment.id) }, { transaction });
  await postTxn({
    campusId, accountId: account.id, date: day, direction: 'in', amount: pay,
    sourceType: 'fee_payment', sourceId: payment.id, description: `Fee receipt ${payment.receipt_no} · ${challan.challan_no}`,
    referenceNo: referenceNo || null, userId: receivedBy, actor,
  }, transaction);

  const paid = money(money(challan.paid_amount) + pay);
  await challan.update({ paid_amount: paid, status: statusFor(challan.total_amount, paid) }, { transaction });
  return payment.id;
};

const recordPayment = async (args) => {
  const paymentId = await sequelize.transaction((transaction) => paymentInside(args, transaction));
  const detail = await getChallanDetail(args.challanId, args.campusId);
  return { paymentId, ...detail };
};

// Several challans paid at once (Collect fee: several months / the class list): ALL are saved or
// NONE (one transaction). items [{ challanId, amount }], the rest shared.
const recordPayments = async ({ campusId, items, ...common }) => {
  if (!items?.length) throw new ApiError(422, 'Enter at least one amount');
  const ids = items.map((i) => Number(i.challanId));
  if (new Set(ids).size !== ids.length) throw new ApiError(422, 'A challan is in the list twice');
  const paymentIds = await sequelize.transaction(async (transaction) => {
    const out = [];
    for (const it of items) out.push(await paymentInside({ ...common, campusId, challanId: Number(it.challanId), amount: it.amount }, transaction));
    return out;
  });
  const results = [];
  for (let i = 0; i < items.length; i += 1) {
    const detail = await getChallanDetail(Number(items[i].challanId), campusId);
    results.push({ challanId: Number(items[i].challanId), paymentId: paymentIds[i], ...detail });
  }
  return { results };
};

// ── Void a payment (a mistake) ──────────────────────────────────────────────────
// Never deleted: marked voided with who / when / why, and no longer counts.
const voidPayment = async ({ paymentId, challanId, campusId, reason, userId }) => {
  await sequelize.transaction(async (transaction) => {
    const challan = await lockOpenChallan(challanId, campusId, transaction);
    if (challan.status === 'carried') {
      throw new ApiError(409, `This challan's balance was carried into ${challan.carriedTo?.challan_no ?? 'a newer challan'}: cancel that challan first, then void this payment`);
    }
    const payment = await FeePayment.findOne({ where: { id: paymentId, challan_id: challan.id }, transaction });
    if (!payment) throw new ApiError(404, 'Payment not found for this challan');
    if (payment.voided_at) throw new ApiError(409, 'This payment is already voided');

    await payment.update({ voided_at: new Date(), voided_by: userId, void_reason: reason }, { transaction });
    await voidBySource('fee_payment', payment.id, { userId, reason }, transaction);
    const paid = money(money(challan.paid_amount) - money(payment.amount));
    await challan.update({
      paid_amount: Math.max(paid, 0),
      status: challan.status === 'cancelled' ? 'cancelled' : statusFor(challan.total_amount, paid),
    }, { transaction });
  });
  return getChallanDetail(challanId, campusId);
};

module.exports = { recordPayment, recordPayments, paymentInside, voidPayment };
