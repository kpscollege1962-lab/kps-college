const { FeeChallan, FeeChallanItem, FeePayment, FinanceAccount, sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, receiptNoFor, OPEN, statusFor, getFeeSettings, localToday } = require('../utils/feeMath');
const { applyFineIfDue, getChallanDetail } = require('./feeChallans.service');
const { defaultAccount, findAccount, postTxn, voidBySource, usable } = require('../../finance/services/ledger.service');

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
// Every payment gets a receipt number RC-000123 and a ledger row into the cash / bank account
// (default: cash → the campus's default cash account; bank / online → the bank account printed on
// the challan if it is still active, else the campus's default bank account, else cash).
const recordPayment = async ({ challanId, campusId, amount, paymentDate, method, referenceNo, receivedBy, notes, accountId }) => {
  const settings = await getFeeSettings(campusId);
  const paymentId = await sequelize.transaction(async (transaction) => {
    const challan = await lockOpenChallan(challanId, campusId, transaction);
    if (challan.status === 'carried') {
      throw new ApiError(409, `This challan was carried into ${challan.carriedTo?.challan_no ?? 'a newer challan'}: take the payment on that one`);
    }
    if (challan.status === 'cancelled') throw new ApiError(409, 'This challan is cancelled');
    if (!OPEN.includes(challan.status)) throw new ApiError(409, 'This challan is already paid');

    challan.items = await FeeChallanItem.findAll({ where: { challan_id: challan.id }, transaction });
    await applyFineIfDue(challan, settings, transaction, localToday());

    const balance = money(money(challan.total_amount) - money(challan.paid_amount));
    const pay = money(amount);
    if (pay <= 0) throw new ApiError(422, 'Enter an amount');
    if (pay > balance) throw new ApiError(422, `The amount is more than the balance of Rs ${balance}`);

    let account = accountId ? await findAccount(campusId, accountId, transaction) : null;
    if (!account && method && method !== 'cash') {
      for (const b of challan.bank_accounts ?? []) {
        account = await FinanceAccount.findOne({ where: { id: b.accountId, ...usable(campusId), type: 'bank', is_active: true }, transaction });
        if (account) break;
      }
      if (!account) account = await defaultAccount(campusId, 'bank', transaction);
    }
    if (!account) account = await defaultAccount(campusId, 'cash', transaction);

    const payment = await FeePayment.create({
      challan_id: challan.id,
      account_id: account.id,
      amount: pay,
      payment_date: paymentDate || localToday(),
      method: method || 'cash',
      reference_no: referenceNo || null,
      received_by: receivedBy,
      notes: notes || null,
    }, { transaction });
    await payment.update({ receipt_no: receiptNoFor(payment.id) }, { transaction });
    await postTxn({
      campusId, accountId: account.id, date: payment.payment_date, direction: 'in', amount: pay,
      sourceType: 'fee_payment', sourceId: payment.id, description: `Fee receipt ${payment.receipt_no} · ${challan.challan_no}`,
      referenceNo: referenceNo || null, userId: receivedBy,
    }, transaction);

    const paid = money(money(challan.paid_amount) + pay);
    await challan.update({ paid_amount: paid, status: statusFor(challan.total_amount, paid) }, { transaction });
    return payment.id;
  });
  const detail = await getChallanDetail(challanId, campusId);
  return { paymentId, ...detail };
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

module.exports = { recordPayment, voidPayment };
