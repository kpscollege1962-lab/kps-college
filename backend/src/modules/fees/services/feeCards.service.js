// Fees → fee cards: a student's fee record for a session on one card, a row per month of the
// session (fee, concession, arrears, fine, challan total, paid, payment date, receipt, balance).
// Accounts come from the ENROLLMENT, never from the session (user, 27 Dec 2026): the card shows
// that enrollment's own challans (amount from its class), 12 months ending at its newest billed
// month (a January 2027 challan billed before promotion = Feb 2026 … Jan 2027). After promotion the
// new enrollment has its own records and card; the old one keeps everything. What is still owed on
// the old one's challans is collected on the new enrollment (2 Jan 2027), so the new card starts
// with a row for each of them ("Dec 2026 (old dues)") until the next challan carries them.
// The design comes from Cards & certificates → Printouts (fee_card); this gives the details.
// Rows and totals are ready to print (formatted text), so every design shows the same figures.
const { Op } = require('sequelize');
const { AcademicSession, Enrollment, FeeChallan, FeeChallanItem, FeePayment, ExamFine } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, OPEN, localToday } = require('../utils/feeMath');
const { olderOf, movedOn } = require('../utils/movedOn');
const { enrollmentsData, shortDate } = require('../../cards/utils/cardData');

const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// 1500 -> "1,500"; 0 -> "" (blank boxes read better on a card than rows of zeros)
const fmt = (v, keepZero = false) => {
  const n = money(v);
  if (!n && !keepZero) return '';
  return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
};

// every month of the session (start_date .. end_date), at most 24
const sessionMonths = (session) => {
  const [sy, sm] = String(session.start_date ?? '').split('-').map(Number);
  const [ey, em] = String(session.end_date ?? '').split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];
  const out = [];
  for (let y = sy, m = sm; (y < ey || (y === ey && m <= em)) && out.length < 24;) {
    out.push({ month: m, year: y });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
};

const STATUS = { paid: 'Paid', partial: 'Part paid', unpaid: 'Unpaid', carried: 'Carried forward' };

// Exam fines marked "Print on the fee card" (Examination → Exam fines) get their own rows under the
// month they were given: they are collected apart from the challans (EXF- numbers). The same kind +
// status of one month = one row; waived fines are left out.
const FINE_SHORT = { absent: 'absent', late: 'late', admit_card: 'admit card', misconduct: 'misconduct', answer_sheet: 'answer sheet', other: 'other' };
const examFineRows = (fines) => {
  const groups = new Map();
  for (const f of fines) {
    const d = new Date(f.createdAt);
    const at = { month: d.getMonth() + 1, year: d.getFullYear() };
    const key = `${at.year}-${at.month}|${f.kind}|${f.status}`;
    const g = groups.get(key) ?? { ...at, kind: f.kind, paid: f.status === 'paid', list: [], amount: 0 };
    g.list.push(f);
    g.amount = money(g.amount + money(f.amount));
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({
    month: g.month,
    year: g.year,
    row: {
      month: `Exam fine: ${FINE_SHORT[g.kind]}${g.list.length > 1 ? ` ×${g.list.length}` : ''}`,
      fee: '', concession: '', arrears: '',
      fine: fmt(g.amount), total: fmt(g.amount), paid: g.paid ? fmt(g.amount) : '', balance: g.paid ? '0' : fmt(g.amount),
      paid_on: g.paid ? shortDate(g.list.map((f) => String(f.paid_on)).sort().pop()) : '',
      receipt_no: g.paid ? g.list.map((f) => `EXF-${f.id}`).join(', ') : '',
      status: g.paid ? 'Paid' : 'Unpaid',
    },
  }));
};

// enrollmentIds = the students of printed challans (fee challan + fee card design): those who
// left keep their card too, so no "active" filter then
const campusCards = async ({ campusId, sessionId, classGroupId, sectionId, enrollmentId, enrollmentIds }) => {
  const session = await AcademicSession.findByPk(sessionId);
  if (!session) throw new ApiError(404, 'Session not found');
  const where = { campus_id: campusId, session_id: sessionId };
  if (enrollmentIds?.length) where.id = enrollmentIds;
  else if (enrollmentId) where.id = enrollmentId; // one student: also one who left or was promoted
  else where.status = 'active';
  if (classGroupId) where.class_group_id = classGroupId;
  if (sectionId) where.section_id = sectionId;
  const enrollments = await Enrollment.findAll({ where, attributes: ['id', 'student_id', 'status'] });
  if (enrollmentId && !enrollments.length) throw new ApiError(404, 'Student not found in this session');
  if (!enrollments.length) return { session: { id: session.id, name: session.name }, cards: [] };

  const older = await olderOf(enrollments);
  const oldIds = [...older.values()].flat().map((o) => o.id);
  const oldDues = oldIds.length ? await FeeChallan.findAll({
    where: { enrollment_id: oldIds, status: { [Op.in]: OPEN } },
    attributes: ['id', 'enrollment_id', 'month', 'year', 'challan_no', 'due_date', 'total_amount', 'paid_amount', 'status'],
    order: [['year', 'ASC'], ['month', 'ASC'], ['id', 'ASC']],
  }) : [];

  const [people, challans, fines] = await Promise.all([
    enrollmentsData(enrollments.map((e) => e.id)),
    FeeChallan.findAll({
      where: { enrollment_id: enrollments.map((e) => e.id), status: { [Op.ne]: 'cancelled' } },
      attributes: ['id', 'enrollment_id', 'month', 'year', 'challan_group', 'due_date', 'total_amount', 'paid_amount', 'status'],
      include: [
        { model: FeeChallanItem, as: 'items', attributes: ['kind', 'amount'] },
        { model: FeePayment, as: 'payments', attributes: ['amount', 'payment_date', 'receipt_no', 'voided_at'], required: false },
      ],
    }),
    ExamFine.findAll({
      where: { enrollment_id: enrollments.map((e) => e.id), on_fee_card: true, status: { [Op.ne]: 'waived' } },
      order: [['createdAt', 'ASC'], ['id', 'ASC']],
    }),
  ]);

  const today = localToday();
  const months = sessionMonths(session);
  const cards = [];
  for (const e of enrollments) {
    const person = people.get(e.id);
    if (!person) continue;
    const mine = challans.filter((c) => c.enrollment_id === e.id);
    // 12 months ending at the enrollment's newest billed month; nothing billed yet (or the newest
    // still in the first 12 months of the enrollment) = from the first month of its year on.
    // A billed month is never left out.
    const idx = (k) => k.year * 12 + (k.month - 1);
    const at = (i) => ({ month: (i % 12) + 1, year: Math.floor(i / 12) });
    const first = months.length ? idx(months[0]) : null;
    const newest = mine.length ? Math.max(...mine.map(idx)) : null;
    let start = newest === null ? first : newest - 11;
    if (first !== null && (start === null || start < first)) start = first;
    if (start === null) start = idx({ month: 1, year: new Date().getFullYear() });
    const keys = Array.from({ length: 12 }, (_, i) => at(start + i));
    for (const c of mine) if (!keys.some((k) => k.month === c.month && k.year === c.year)) keys.push({ month: c.month, year: c.year });
    keys.sort((a, b) => idx(a) - idx(b));

    const sum = { fee: 0, concession: 0, fine: 0, paid: 0, balance: 0 };
    const myFines = fines.filter((f) => f.enrollment_id === e.id);
    for (const f of myFines) {
      sum.fine += money(f.amount);
      if (f.status === 'paid') sum.paid += money(f.amount); else sum.balance += money(f.amount);
    }
    const extra = examFineRows(myFines);

    // a row per challan of the month: the main fee challan first, then the separate ones
    // (Transport, Examination … step 67) as "Jan 2027 · Transport"
    const rowOf = (c, label) => {
      const of = (kind) => (c.items ?? []).filter((i) => (i.kind ?? 'fee') === kind).reduce((t, i) => t + money(i.amount), 0);
      const pays = (c.payments ?? []).filter((p) => !p.voided_at).sort((a, b) => String(a.payment_date).localeCompare(String(b.payment_date)));
      const paid = pays.reduce((t, p) => t + money(p.amount), 0);
      const open = OPEN.includes(c.status);
      const balance = open ? money(money(c.total_amount) - money(c.paid_amount)) : 0;
      sum.fee += of('fee'); sum.concession += -of('concession'); sum.fine += of('fine'); sum.paid += paid; sum.balance += balance;
      return {
        month: label,
        group: c.challan_group || '',
        fee: fmt(of('fee')),
        concession: fmt(-of('concession')),
        arrears: fmt(of('arrears')),
        fine: fmt(of('fine')),
        total: fmt(c.total_amount, true),
        paid: fmt(paid),
        balance: c.status === 'carried' ? 'Carried' : fmt(balance, true),
        paid_on: pays.length ? shortDate(pays[pays.length - 1].payment_date) : '',
        receipt_no: pays.map((p) => p.receipt_no).filter(Boolean).join(', '),
        status: open && c.due_date < today ? 'Overdue' : (STATUS[c.status] ?? ''),
      };
    };
    const monthRows = keys.map(({ month, year }) => {
      const label = `${SHORT[month - 1]} ${year}`;
      const list = mine.filter((x) => x.month === month && x.year === year)
        .sort((a, b) => (a.challan_group || '').localeCompare(b.challan_group || '') || a.id - b.id);
      if (!list.length) return [{ month: label, fee: '', concession: '', arrears: '', fine: '', total: '', paid: '', balance: '', paid_on: '', receipt_no: '', status: '' }];
      return list.map((c) => rowOf(c, c.challan_group ? `${label} · ${c.challan_group}` : label));
    });

    // the old session's challans still owed: only what is left of them
    const mineOld = (older.get(e.id) ?? []).map((o) => o.id);
    const oldRows = oldDues.filter((c) => mineOld.includes(c.enrollment_id)).map((c) => {
      const owed = money(money(c.total_amount) - money(c.paid_amount));
      sum.balance += owed;
      return {
        month: `${SHORT[c.month - 1]} ${c.year} (old dues)`, group: '', fee: '', concession: '', arrears: fmt(owed), fine: '',
        total: fmt(owed), paid: '', balance: fmt(owed, true), paid_on: '', receipt_no: '',
        status: c.due_date < today ? 'Overdue' : 'Unpaid',
      };
    });

    // each fine under its month; a month that is not on the card = at the end
    const onCard = (x) => keys.some((k) => k.month === x.month && k.year === x.year);
    const rows = [
      ...oldRows,
      ...keys.flatMap((k, i) => [...monthRows[i], ...extra.filter((x) => x.month === k.month && x.year === k.year).map((x) => x.row)]),
      ...extra.filter((x) => !onCard(x)).map((x) => x.row),
    ];

    // everything billed on the card = paid + still owed (fees, old dues, fines, less concessions);
    // a month carried into the next is counted once, so the Total column adds up:
    // charged − paid = owed now (29 Dec 2026, client: the Total column had no total)
    const charged = money(sum.paid + sum.balance);
    const { _sort, ...data } = person; // eslint-disable-line no-unused-vars
    cards.push({
      enrollmentId: e.id,
      sort: _sort,
      data: {
        ...data,
        session: session.name,
        fee_charged: fmt(charged, true),
        fee_concessions: fmt(sum.concession, true),
        fee_fines: fmt(sum.fine, true),
        fee_paid: fmt(sum.paid, true),
        fee_balance: fmt(sum.balance, true),
      },
      rows,
      // the total row: owed now = open balances (carried months are counted once, in the later month)
      totals: {
        fee: fmt(sum.fee, true), concession: fmt(sum.concession), fine: fmt(sum.fine), total: fmt(charged, true), paid: fmt(sum.paid, true), balance: fmt(sum.balance, true),
      },
    });
  }
  cards.sort((a, b) => String(a.sort).localeCompare(String(b.sort)));
  return { session: { id: session.id, name: session.name }, cards: cards.map(({ sort, ...c }) => c) }; // eslint-disable-line no-unused-vars
};

// The cards of one campus. enrollmentIds may also hold old enrollments at the OTHER campus of
// students who are at this one now (their old dues are collected and printed here): those cards
// come from the campus they belong to.
const feeCards = async (args) => {
  const result = await campusCards(args);
  const have = new Set(result.cards.map((c) => c.enrollmentId));
  const missing = (args.enrollmentIds ?? []).map(Number).filter((id) => !have.has(id));
  if (!missing.length) return result;
  const others = await Enrollment.findAll({
    where: { id: missing, session_id: args.sessionId, campus_id: { [Op.ne]: args.campusId } },
    attributes: ['id', 'student_id', 'campus_id', 'status'],
  });
  const now = await movedOn(others);
  const byCampus = new Map();
  for (const e of others) {
    if (now.get(e.id)?.campus_id !== Number(args.campusId)) continue;
    byCampus.set(e.campus_id, [...(byCampus.get(e.campus_id) ?? []), e.id]);
  }
  for (const [campusId, ids] of byCampus) {
    const more = await campusCards({ campusId, sessionId: args.sessionId, enrollmentIds: ids });
    result.cards.push(...more.cards);
  }
  return result;
};

module.exports = { feeCards };
