const { Op } = require('sequelize');
const {
  FeeChallan, FeeChallanItem, FeeHead, FeeStructure, StudentFeeItem, FeeOpeningBalance, Enrollment,
} = require('../../../models');
const { money, periodLabel, statusFor, localToday } = require('../utils/feeMath');

// "This month's challan" (30 Dec 2026, client): a student's own amount (transport, a fine …) or old
// dues saved with apply = 'now' go on the challan already made for the current month, not only on
// the next challan generated. Runs inside the save's transaction.
//   the challan:  this month's challan of the fee head's group (Transport …), else this month's main
//                 fee challan; when it was carried into a newer challan, the one it went into (the
//                 challan being paid now). No challan this month yet = nothing changes now: the
//                 amount is charged when the month's challan is generated.
//   the amount:   the student's own amount (0 = not charged), no own amount = the class amount; the
//                 head's line on that challan is set to it (added, changed or removed). A one-time
//                 amount is then marked charged on that challan, so the next challan never brings it
//                 again.
//   concessions:  worked out again for the month (concessionSync), like any change of a challan.
//   paid money:   never touched: a challan is never put below what was paid on it (kept, with the
//                 reason); a paid challan that now owes more becomes part paid.

const thisMonth = () => {
  const [y, m] = localToday().split('-').map(Number);
  return { month: m, year: y, label: periodLabel(m, y), ym: `${y}-${String(m).padStart(2, '0')}` };
};

// this month's challan of `group` ('' = main; a missing group challan falls back to main), followed
// through carried challans to the one being paid now
const targetOf = async (enrollmentId, sessionId, group, transaction) => {
  const { month, year, label } = thisMonth();
  const list = await FeeChallan.findAll({
    where: { enrollment_id: enrollmentId, session_id: sessionId, month, year, status: { [Op.ne]: 'cancelled' } },
    transaction,
  });
  let c = list.find((x) => (x.challan_group ?? '') === group) ?? list.find((x) => !x.challan_group) ?? null;
  if (!c) return { reason: `no challan for ${label} yet: it is charged when that challan is made` };
  const seen = new Set();
  while (c && c.status === 'carried' && c.carried_to_challan_id && !seen.has(c.id)) {
    seen.add(c.id);
    c = await FeeChallan.findByPk(c.carried_to_challan_id, { transaction });
  }
  if (!c || c.status === 'cancelled' || c.status === 'carried') return { reason: `the ${label} challan is closed` };
  return { challan: await FeeChallan.findByPk(c.id, { transaction, lock: transaction.LOCK.UPDATE }) };
};

// what the challan says now, for the answer
const line = (c, name) => ({ challanNo: c.challan_no, period: periodLabel(c.month, c.year), ...(name ? { name } : {}) });

const setTotal = async (challan, delta, transaction) => {
  const total = money(money(challan.total_amount) + delta);
  await challan.update({ total_amount: total, status: statusFor(total, money(challan.paid_amount)) }, { transaction });
};

// concessions of the month again (the fee lines changed)
const resync = async (studentIds, transaction) => {
  const { syncChallans } = require('./concessionSync.service');
  const { ym } = thisMonth();
  for (const studentId of studentIds) await syncChallans({ studentId, duration: 'temporary', ranges: [{ from: ym, to: ym }] }, transaction);
};

// entries: [{ enrollmentId, feeHeadId }] whose own amount was just saved (or cleared)
// → { month, applied: [{ challanNo, period, name }], kept: [{ name, reason }] }
const applyOwnAmountsNow = async ({ campusId, sessionId, entries }, transaction) => {
  const { label } = thisMonth();
  const out = { month: label, applied: [], kept: [] };
  if (!entries.length) return out;
  const enrollments = await Enrollment.findAll({
    where: { id: [...new Set(entries.map((e) => e.enrollmentId))], campus_id: campusId },
    attributes: ['id', 'student_id', 'class_group_id', 'section_id'],
    include: [{ association: 'student', attributes: ['id', 'full_name', 'gender'] }],
    transaction,
  });
  const enrollmentOf = new Map(enrollments.map((e) => [e.id, e]));
  const heads = new Map((await FeeHead.findAll({ where: { id: [...new Set(entries.map((e) => e.feeHeadId))] }, transaction })).map((h) => [h.id, h]));
  const touched = new Set();
  for (const { enrollmentId, feeHeadId } of entries) {
    const e = enrollmentOf.get(enrollmentId);
    const head = heads.get(feeHeadId);
    if (!e || !head) continue;
    const name = e.student?.full_name ?? null;
    const target = await targetOf(e.id, sessionId, head.challan_group || '', transaction);
    if (!target.challan) { out.kept.push({ name, reason: target.reason }); continue; }
    const challan = target.challan;
    // the amount now: own amount, else the class (section) amount
    const own = await StudentFeeItem.findOne({ where: { enrollment_id: e.id, fee_head_id: head.id }, transaction });
    let amount = 0;
    if (own) amount = money(own.amount);
    else {
      const st = await FeeStructure.findAll({ where: { campus_id: campusId, session_id: sessionId, class_group_id: e.class_group_id, fee_head_id: head.id }, transaction });
      const s = st.find((x) => x.section_id !== null && x.section_id === e.section_id) ?? st.find((x) => x.section_id === null);
      amount = s ? money(s.amount) : 0;
    }
    const lines = await FeeChallanItem.findAll({ where: { challan_id: challan.id, kind: 'fee', fee_head_id: head.id }, transaction });
    const before = money(lines.reduce((t, l) => t + money(l.amount), 0));
    const delta = money(amount - before);
    if (delta === 0) {
      if (own && head.frequency === 'once' && amount > 0) await own.update({ charged_challan_id: challan.id }, { transaction });
      out.applied.push(line(challan, name));
      continue;
    }
    if (money(money(challan.total_amount) + delta) < money(challan.paid_amount)) {
      out.kept.push({ name, reason: `Rs ${money(challan.paid_amount)} is already paid on ${challan.challan_no}, more than the new amount` });
      continue;
    }
    if (lines.length) await FeeChallanItem.destroy({ where: { id: lines.map((l) => l.id) }, transaction });
    if (amount > 0) await FeeChallanItem.create({ challan_id: challan.id, fee_head_id: head.id, kind: 'fee', label: null, amount }, { transaction });
    await setTotal(challan, delta, transaction);
    if (own && head.frequency === 'once' && amount > 0) await own.update({ charged_challan_id: challan.id }, { transaction });
    out.applied.push(line(challan, name));
    touched.add(e.student_id);
  }
  await resync([...touched], transaction);
  return out;
};

// Old dues (opening balance) of these students on this month's main fee challan, once.
const applyOpeningNow = async ({ sessionId, enrollmentIds }, transaction) => {
  const { label } = thisMonth();
  const out = { month: label, applied: [], kept: [] };
  for (const enrollmentId of enrollmentIds) {
    const row = await FeeOpeningBalance.findOne({ where: { session_id: sessionId, enrollment_id: enrollmentId, carried_challan_id: null }, transaction });
    if (!row || !(money(row.amount) > 0)) continue;
    const target = await targetOf(enrollmentId, sessionId, '', transaction);
    if (!target.challan) { out.kept.push({ enrollmentId, reason: target.reason }); continue; }
    const challan = target.challan;
    const amount = money(row.amount);
    await FeeChallanItem.create({
      challan_id: challan.id, fee_head_id: null, kind: 'arrears', label: row.note ? `Previous dues (${row.note})` : 'Previous dues', amount,
    }, { transaction });
    await setTotal(challan, amount, transaction);
    await row.update({ carried_challan_id: challan.id }, { transaction });
    out.applied.push({ ...line(challan), enrollmentId });
  }
  return out;
};

module.exports = { applyOwnAmountsNow, applyOpeningNow, thisMonth };
