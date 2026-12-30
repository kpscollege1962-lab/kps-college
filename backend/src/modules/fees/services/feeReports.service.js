const { Op } = require('sequelize');
const {
  Enrollment, Student, StudentContact, ClassGroup, Section, FeeChallan, FeeChallanItem, FeePayment, User,
} = require('../../../models');
const { money, OPEN, getFeeSettings, fineDueOn, periodLabel, localToday } = require('../utils/feeMath');

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || null : null);
const classOf = (e) => ({
  classGroupId: e.class_group_id, className: e.classGroup?.name ?? null, level: e.classGroup?.level ?? 0,
  sectionId: e.section_id, sectionName: e.section?.name ?? null, classNo: e.class_no,
});

// ── Defaulters ───────────────────────────────────────────────────────────────────
// Students with an open challan past its due date: what they owe, since when, and the parents' numbers.
// Ranges: due date from / to, amount owed min / max, at least N months pending.
const defaulters = async ({ campusId, sessionId, classGroupId, sectionId, dueFrom, dueTo, minBalance, maxBalance, minMonths }) => {
  const today = localToday();
  const due = { [Op.lt]: today };
  if (dueFrom) due[Op.gte] = String(dueFrom).slice(0, 10);
  if (dueTo && String(dueTo).slice(0, 10) < today) due[Op.lte] = String(dueTo).slice(0, 10);
  const settings = await getFeeSettings(campusId);
  const enrollmentWhere = {};
  if (classGroupId) enrollmentWhere.class_group_id = classGroupId;
  if (sectionId) enrollmentWhere.section_id = sectionId;

  const challans = await FeeChallan.findAll({
    where: { campus_id: campusId, session_id: sessionId, status: { [Op.in]: OPEN }, due_date: due },
    include: [
      {
        model: Enrollment, as: 'enrollment', required: true, where: enrollmentWhere,
        include: [
          {
            model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'],
            include: [{ model: StudentContact, as: 'contacts', attributes: ['id', 'label', 'name', 'phone', 'is_primary', 'gender'] }],
          },
          { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
          { model: Section, as: 'section', attributes: ['id', 'name'] },
        ],
      },
      { model: FeeChallanItem, as: 'items' },
    ],
  });

  const rows = challans.map((c) => {
    const arrears = c.items.filter((i) => i.kind === 'arrears');
    const balance = money(money(c.total_amount) - money(c.paid_amount));
    const s = c.enrollment.student;
    return {
      challanId: c.id,
      challanNo: c.challan_no,
      enrollmentId: c.enrollment_id,
      period: periodLabel(c.month, c.year),
      group: c.challan_group || '',
      dueDate: c.due_date,
      daysLate: Math.max(0, Math.round((Date.parse(today) - Date.parse(c.due_date)) / 86400000)),
      monthsPending: 1 + arrears.length,
      balance,
      pendingFine: fineDueOn(c, c.items, settings, today),
      student: {
        id: s.id, fullName: s.full_name, fatherName: s.father_name, grNo: s.gr_no,
        contacts: (s.contacts ?? [])
          .map((x) => ({ id: x.id, label: x.label, name: x.name, phone: x.phone, isPrimary: Boolean(x.is_primary) }))
          .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
      },
      class: classOf(c.enrollment),
    };
  }).filter((r) => r.balance > 0
      && (minBalance == null || r.balance >= minBalance)
      && (maxBalance == null || r.balance <= maxBalance)
      && (minMonths == null || r.monthsPending >= minMonths))
    .sort((a, b) => b.balance - a.balance);

  return {
    rows,
    totals: {
      students: new Set(rows.map((r) => r.enrollmentId)).size,
      balance: money(rows.reduce((s, r) => s + r.balance, 0)),
    },
  };
};

// ── Collection (cash received) ───────────────────────────────────────────────────
// Every non-voided payment with payment date in [from, to]: totals by method, by day and by
// who received it, plus the receipts. Voided ones are counted separately.
const collection = async ({ campusId, from, to }) => {
  const payments = await FeePayment.findAll({
    where: { payment_date: { [Op.between]: [from, to] } },
    include: [
      {
        model: FeeChallan, as: 'challan', required: true, where: { campus_id: campusId },
        attributes: ['id', 'challan_no', 'month', 'year', 'challan_group', 'enrollment_id'],
        include: [{
          model: Enrollment, as: 'enrollment',
          include: [
            { model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] },
            { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
            { model: Section, as: 'section', attributes: ['id', 'name'] },
          ],
        }],
      },
      { model: User, as: 'receivedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
    ],
    order: [['payment_date', 'ASC'], ['id', 'ASC']],
  });

  const live = payments.filter((p) => !p.voided_at);
  const add = (map, key, amount) => map.set(key, money((map.get(key) ?? 0) + amount));
  const byMethod = new Map();
  const byDay = new Map();
  const byReceiver = new Map();
  for (const p of live) {
    add(byMethod, p.method, money(p.amount));
    add(byDay, p.payment_date, money(p.amount));
    add(byReceiver, userName(p.receivedByUser) ?? 'Unknown', money(p.amount));
  }
  return {
    from, to,
    total: money(live.reduce((s, p) => s + money(p.amount), 0)),
    count: live.length,
    voidedCount: payments.length - live.length,
    byMethod: [...byMethod].map(([method, amount]) => ({ method, amount })),
    byDay: [...byDay].map(([date, amount]) => ({ date, amount })),
    byReceiver: [...byReceiver].map(([name, amount]) => ({ name, amount })),
    receipts: payments.map((p) => ({
      id: p.id,
      receiptNo: p.receipt_no,
      date: p.payment_date,
      amount: money(p.amount),
      method: p.method,
      referenceNo: p.reference_no,
      voided: Boolean(p.voided_at),
      receivedById: p.received_by ?? null,
      receivedByName: userName(p.receivedByUser),
      challanId: p.challan.id,
      challanNo: p.challan.challan_no,
      period: periodLabel(p.challan.month, p.challan.year),
      group: p.challan.challan_group || '',
      enrollmentId: p.challan.enrollment_id,
      student: { id: p.challan.enrollment.student.id, fullName: p.challan.enrollment.student.full_name, grNo: p.challan.enrollment.student.gr_no },
      class: classOf(p.challan.enrollment),
    })),
  };
};

// ── Month summary per class ──────────────────────────────────────────────────────
// For the challans of one month: how many, billed (this month's own lines), arrears brought in,
// collected so far, still owed, and how many are paid / part-paid / unpaid / carried.
const monthSummary = async ({ campusId, sessionId, month, year }) => {
  const challans = await FeeChallan.findAll({
    where: { campus_id: campusId, session_id: sessionId, month, year, status: { [Op.ne]: 'cancelled' } },
    include: [
      {
        model: Enrollment, as: 'enrollment', attributes: ['id', 'class_group_id', 'section_id'],
        include: [
          { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
          { model: Section, as: 'section', attributes: ['id', 'name'] },
        ],
      },
      { model: FeeChallanItem, as: 'items', attributes: ['kind', 'amount'] },
    ],
  });
  const byClass = new Map();
  const blank = () => ({ challans: 0, billed: 0, arrears: 0, collected: 0, outstanding: 0, paid: 0, partial: 0, unpaid: 0, carried: 0 });
  const totals = blank();
  for (const c of challans) {
    const key = `${c.enrollment.class_group_id}-${c.enrollment.section_id}`;
    if (!byClass.has(key)) {
      byClass.set(key, {
        key, classGroupId: c.enrollment.class_group_id, sectionId: c.enrollment.section_id,
        className: c.enrollment.classGroup?.name ?? null, level: c.enrollment.classGroup?.level ?? 0,
        sectionName: c.enrollment.section?.name ?? null, ...blank(),
      });
    }
    const row = byClass.get(key);
    const arrears = money(c.items.filter((i) => i.kind === 'arrears').reduce((s, i) => s + money(i.amount), 0));
    const billed = money(money(c.total_amount) - arrears);
    const outstanding = OPEN.includes(c.status) ? money(money(c.total_amount) - money(c.paid_amount)) : 0;
    for (const t of [row, totals]) {
      t.challans += 1;
      t.billed = money(t.billed + billed);
      t.arrears = money(t.arrears + arrears);
      t.collected = money(t.collected + money(c.paid_amount));
      t.outstanding = money(t.outstanding + outstanding);
      t[c.status === 'overdue' ? 'unpaid' : c.status] += 1;
    }
  }
  const rows = [...byClass.values()].sort((a, b) => a.level - b.level || String(a.sectionName).localeCompare(String(b.sectionName)));
  return { month, year, period: periodLabel(month, year), rows, totals };
};

module.exports = { defaulters, collection, monthSummary };
