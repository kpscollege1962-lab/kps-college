const { Op } = require('sequelize');
const {
  FeeChallan, FeeChallanItem, FeePayment, FeeHead, AcademicSession, StudentConcession, Enrollment,
} = require('../../../models');
const { money, periodLabel, periodIndex, OPEN, statusFor } = require('../utils/feeMath');
const { concessionLines, SIBLING_LABEL } = require('../utils/concessionLines');

// A concession given / changed / switched on or off changes the payable amount of challans that
// ALREADY exist (Dec 2026, user: "after concession the payable amount does not change"):
//   open (unpaid / part paid)      its concession lines are worked out again
//   carried into a newer challan   temporary concession only (months are given, e.g. a medical
//                                  leave given afterwards): the old month gets it and the arrears
//                                  line of the newer challan goes down with it
//   paid                           never touched, except one that a concession (not money) settled:
//                                  otherwise a concession given by mistake could not be undone
// A challan never goes below what was already paid on it. Challans of completed sessions stay.
// Fee amounts themselves are never re-read here: only the concession lines change.

const sum = (rows) => money(rows.reduce((s, r) => s + money(r.amount), 0));
const time = (d) => new Date(d).getTime();
const sig = (lines) => lines.map((l) => `${l.fee_head_id ?? ''}|${l.label}|${money(l.amount)}`).sort().join('\n');
const arrearsLabel = (c) => `Arrears: ${periodLabel(c.month, c.year)} (${c.challan_no})`;

// { changed: [{ challanNo, period, totalBefore, total, balanceBefore, balance }], kept: [{ challanNo, period, reason }] }
// ranges (temporary only): [{ from: 'YYYY-MM', to }] = the months before and after the change.
const syncChallans = async ({ studentId, duration, ranges = [] }, transaction) => {
  const enrollments = await Enrollment.findAll({ where: { student_id: studentId }, attributes: ['id'], transaction });
  const sessions = await AcademicSession.findAll({ where: { status: { [Op.ne]: 'completed' } }, attributes: ['id'], transaction });
  const challans = await FeeChallan.findAll({
    where: { enrollment_id: enrollments.map((e) => e.id), session_id: sessions.map((s) => s.id), status: { [Op.ne]: 'cancelled' } },
    order: [['year', 'ASC'], ['month', 'ASC'], ['id', 'ASC']],
    transaction,
    lock: transaction.LOCK.UPDATE,
  });
  if (!challans.length) return { changed: [], kept: [] };

  const ids = challans.map((c) => c.id);
  const [items, payments, concessions] = [
    await FeeChallanItem.findAll({ where: { challan_id: ids }, order: [['id', 'ASC']], transaction }),
    await FeePayment.findAll({ where: { challan_id: ids, voided_at: null }, attributes: ['challan_id', 'createdAt'], transaction }),
    await StudentConcession.findAll({ where: { student_id: studentId, is_active: true }, order: [['duration', 'ASC'], ['id', 'ASC']], transaction }),
  ];
  const headIds = [...new Set([...items, ...concessions].map((i) => i.fee_head_id).filter(Boolean))];
  const headById = new Map((await FeeHead.findAll({ where: { id: headIds }, transaction })).map((h) => [h.id, h]));

  const byId = new Map(challans.map((c) => [c.id, {
    row: c, items: items.filter((i) => i.challan_id === c.id), total: money(c.total_amount), paid: money(c.paid_amount),
  }]));
  const all = [...byId.values()];
  // enrollment-session-group -> its newest challan (each challan group has its own chain, step 67)
  const chainKey = (c) => `${c.row.enrollment_id}-${c.row.session_id}-${c.row.challan_group ?? ''}`;
  const latest = new Map();
  for (const c of all) latest.set(chainKey(c), c);
  const isLatest = (c) => latest.get(chainKey(c)) === c;

  // paid in full by the concession and not by money: the concession line is newer than the last payment
  const settledByConcession = (c) => {
    if (c.row.status !== 'paid' || !isLatest(c)) return false;
    const lines = c.items.filter((i) => i.kind === 'concession');
    if (!lines.length) return false;
    const paidAt = Math.max(0, ...payments.filter((p) => p.challan_id === c.row.id).map((p) => time(p.createdAt)));
    return lines.some((l) => time(l.createdAt) > paidAt);
  };
  const adjustable = (c) => OPEN.includes(c.row.status) || settledByConcession(c);
  const monthKey = (c) => `${c.row.year}-${String(c.row.month).padStart(2, '0')}`;
  const covered = (c) => ranges.some((r) => r.from <= monthKey(c) && monthKey(c) <= r.to);

  const linesFor = (c) => {
    const key = monthKey(c);
    const temporary = concessions.filter((x) => x.duration === 'temporary'
      && String(x.from_month).slice(0, 7) <= key && key <= String(x.to_month).slice(0, 7));
    // a carried month keeps the sibling concession it was billed with (it is not given backwards)
    const permanent = c.row.status === 'carried'
      ? c.items.filter((i) => i.kind === 'concession' && String(i.label).startsWith(SIBLING_LABEL))
        .map((i) => ({ fee_head_id: i.fee_head_id, kind: 'sibling', mode: 'fixed', value: -money(i.amount), label: i.label }))
      : concessions.filter((x) => x.duration === 'permanent');
    if (c.row.status === 'carried') return concessionLines(c.items.filter((i) => i.kind === 'fee'), [...permanent, ...temporary], headById);
    // the month's challans of the student (main fee + separate groups) share the concessions:
    // worked out once over all their fees (oldest challan first, like generating), this one's part kept
    // (a carried challan of the month keeps what it was billed with, but its fees still come first)
    const month = all.filter((x) => x.row.enrollment_id === c.row.enrollment_id
      && x.row.session_id === c.row.session_id && monthKey(x) === key).sort((a, b) => a.row.id - b.row.id);
    const fees = month.flatMap((x) => x.items.filter((i) => i.kind === 'fee')
      .map((i) => ({ fee_head_id: i.fee_head_id, kind: 'fee', amount: money(i.amount), owner: x.row.id })));
    return concessionLines(fees, [...permanent, ...temporary], headById)
      .filter((l) => l.owner === c.row.id).map(({ owner, ...l }) => l); // eslint-disable-line no-unused-vars
  };

  const before = new Map(all.map((c) => [c, { total: c.total, paid: c.paid, status: c.row.status }]));
  const touched = new Set();
  const kept = [];
  const keep = (c, reason) => kept.push({ challanNo: c.row.challan_no, period: periodLabel(c.row.month, c.row.year), reason });

  for (const c of all.sort((a, b) => periodIndex(a.row.month, a.row.year) - periodIndex(b.row.month, b.row.year))) {
    // permanent has no months: today's challan(s), not the history
    if (duration === 'temporary' ? !covered(c) : !(adjustable(c) || (isLatest(c) && c.row.status === 'paid'))) continue;
    const old = c.items.filter((i) => i.kind === 'concession');
    const next = linesFor(c);
    if (sig(old) === sig(next)) continue;
    const delta = money(sum(next) - sum(old));

    // the challans its balance went through, up to the one to pay now
    const chain = [c];
    while (chain[chain.length - 1].row.status === 'carried') {
      const to = byId.get(chain[chain.length - 1].row.carried_to_challan_id);
      if (!to || chain.includes(to)) break;
      chain.push(to);
    }
    const end = chain[chain.length - 1];
    if (!adjustable(end)) {
      keep(c, end === c ? 'already paid' : `its balance went into ${end.row.challan_no}, which is already paid`);
      continue;
    }
    const over = chain.find((x) => money(x.total + delta) < x.paid);
    if (over) {
      keep(c, `Rs ${over.paid.toLocaleString('en-US')} is already paid on ${over.row.challan_no}, more than the new amount (Rs ${money(over.total + delta).toLocaleString('en-US')})`);
      continue;
    }

    if (old.length) await FeeChallanItem.destroy({ where: { id: old.map((i) => i.id) }, transaction });
    const fresh = next.length ? await FeeChallanItem.bulkCreate(next.map((l) => ({ ...l, challan_id: c.row.id })), { transaction }) : [];
    c.items = [...c.items.filter((i) => i.kind !== 'concession'), ...fresh];
    c.total = money(c.total + delta);
    touched.add(c);
    // the same difference on the "Arrears: Oct 2026 (CH-…)" line of each newer challan
    for (let i = 1; i < chain.length && delta !== 0; i += 1) {
      const from = chain[i - 1];
      const to = chain[i];
      const label = arrearsLabel(from.row);
      const line = to.items.find((x) => x.kind === 'arrears' && x.label === label);
      const amount = money(from.total - from.paid);
      if (line && amount > 0) await line.update({ amount }, { transaction });
      else if (line) { await line.destroy({ transaction }); to.items = to.items.filter((x) => x !== line); }
      else if (amount > 0) to.items.push(await FeeChallanItem.create({ challan_id: to.row.id, fee_head_id: null, kind: 'arrears', label, amount }, { transaction }));
      to.total = money(to.total + delta);
      touched.add(to);
    }
  }

  const changed = [];
  for (const c of touched) {
    const was = before.get(c);
    const status = was.status === 'carried' ? 'carried' : statusFor(c.total, c.paid);
    await c.row.update({ total_amount: c.total, status }, { transaction });
    if (status !== 'carried' && c.total !== was.total) {
      changed.push({
        challanNo: c.row.challan_no, period: periodLabel(c.row.month, c.row.year),
        totalBefore: was.total, total: c.total, balanceBefore: money(was.total - was.paid), balance: money(c.total - c.paid),
      });
    }
  }
  return { changed, kept };
};

module.exports = { syncChallans };
