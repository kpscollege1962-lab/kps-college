const { Op } = require('sequelize');
const {
  sequelize, FeeClearance, FeeChallan, FeeChallanItem, FeeOpeningBalance, Enrollment, Student, ClassGroup, Section,
  Campus, AcademicSession, User, CardIssue, CardIssueItem, CardTemplate,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, OPEN, periodLabel, periodIndex, getFeeSettings, fineDueOn, localToday } = require('../utils/feeMath');

// ── Fee clearance ────────────────────────────────────────────────────────────────
// The accounts office closes a student's fee account when the student leaves: only when nothing
// is owed at ANY campus (open challans incl. a pending late fine, old dues not yet billed). A
// closed account gets no new challans, and a school leaving certificate (SLC) is refused until the
// account is closed (cards.service). Reopening keeps the record (who / when / why).

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username : null);
const LEFT = ['withdrawn', 'transferred', 'passed_out'];

// What the student owes now, at every campus, and what they paid.
const owedOf = async (studentId, { transaction } = {}) => {
  const enrollments = await Enrollment.findAll({ where: { student_id: studentId }, attributes: ['id', 'campus_id'], transaction });
  const ids = enrollments.map((e) => e.id);
  if (!ids.length) return { owed: 0, challans: [], oldDues: 0, paidTotal: 0, lastMonth: null };
  const [challans, opening] = await Promise.all([
    FeeChallan.findAll({
      where: { enrollment_id: { [Op.in]: ids }, status: { [Op.ne]: 'cancelled' } },
      include: [
        { model: FeeChallanItem, as: 'items', attributes: ['kind', 'amount'] },
        { model: Campus, as: 'campus', attributes: ['id', 'name'] },
      ],
      transaction,
    }),
    FeeOpeningBalance.findAll({
      where: { enrollment_id: { [Op.in]: ids }, carried_challan_id: null, amount: { [Op.gt]: 0 } },
      attributes: ['amount'], transaction,
    }),
  ]);
  const settings = new Map();
  for (const cid of new Set(challans.map((c) => c.campus_id))) settings.set(cid, await getFeeSettings(cid, transaction));
  const today = localToday();
  const open = challans.filter((c) => OPEN.includes(c.status)).map((c) => {
    const fine = fineDueOn(c, c.items, settings.get(c.campus_id), today);
    return {
      id: c.id, challanNo: c.challan_no, period: periodLabel(c.month, c.year), campusName: c.campus?.name ?? null,
      balance: money(money(c.total_amount) - money(c.paid_amount) + fine), fine,
    };
  });
  const oldDues = money(opening.reduce((s, o) => s + money(o.amount), 0));
  const last = challans.reduce((best, c) => (!best || periodIndex(c.month, c.year) > periodIndex(best.month, best.year) ? c : best), null);
  return {
    owed: money(open.reduce((s, c) => s + c.balance, 0) + oldDues),
    challans: open,
    oldDues,
    paidTotal: money(challans.reduce((s, c) => s + money(c.paid_amount), 0)),
    lastMonth: last ? periodLabel(last.month, last.year) : null,
  };
};

const clearanceDto = (c) => (c ? {
  id: c.id,
  status: c.status,
  campusId: c.campus_id,
  campusName: c.campus?.name ?? null,
  studentId: c.student_id,
  enrollmentId: c.enrollment_id,
  note: c.note,
  paidTotal: money(c.paid_total),
  lastMonth: c.last_month,
  closedAt: c.closed_at,
  closedByName: userName(c.closedByUser),
  reopenedAt: c.reopened_at,
  reopenedByName: userName(c.reopenedByUser),
  reopenReason: c.reopen_reason,
} : null);

const clearanceIncludes = () => [
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
  { model: User, as: 'closedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
  { model: User, as: 'reopenedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

const activeClearance = (studentId, transaction) => FeeClearance.findOne({
  where: { student_id: studentId, status: 'closed' }, include: clearanceIncludes(), transaction,
});

// students (of the given ids) whose fee account is closed
const closedStudentIds = async (studentIds) => {
  if (!studentIds.length) return new Set();
  const rows = await FeeClearance.findAll({ where: { student_id: { [Op.in]: studentIds }, status: 'closed' }, attributes: ['student_id'] });
  return new Set(rows.map((r) => r.student_id));
};

// The student's latest enrollment at this campus (404 when never enrolled here).
const enrollmentAt = async (campusId, studentId, transaction) => {
  const e = await Enrollment.findOne({
    where: { student_id: studentId, campus_id: campusId },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'photo_url', 'date_of_birth', 'address'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
      { model: AcademicSession, as: 'session', attributes: ['id', 'name', 'start_date'] },
    ],
    order: [[{ model: AcademicSession, as: 'session' }, 'start_date', 'DESC'], ['id', 'DESC']],
    transaction,
  });
  if (!e) throw new ApiError(404, 'This student was never enrolled at this campus');
  return e;
};

const studentDto = (e) => ({
  id: e.student.id,
  fullName: e.student.full_name,
  fatherName: e.student.father_name,
  grNo: e.student.gr_no,
  photoUrl: e.student.photo_url ?? null,
  dateOfBirth: e.student.date_of_birth ?? null,
  address: e.student.address ?? null,
  enrollmentId: e.id,
  enrollmentStatus: e.status,
  leftOn: e.left_on ?? null,
  className: e.classGroup?.name ?? null,
  sectionName: e.section?.name ?? null,
  sessionName: e.session?.name ?? null,
});

// One student's clearance: what is owed, the library state, the current clearance and history.
const clearanceStatus = async ({ campusId, studentId }) => {
  const e = await enrollmentAt(campusId, studentId);
  const { clearanceOf } = require('../../library/services/library.service');
  const [owed, current, history, library] = await Promise.all([
    owedOf(studentId),
    activeClearance(studentId),
    FeeClearance.findAll({ where: { student_id: studentId }, include: clearanceIncludes(), order: [['id', 'DESC']], limit: 10 }),
    clearanceOf(studentId),
  ]);
  return {
    student: studentDto(e),
    ...owed,
    library,
    clearance: clearanceDto(current),
    history: history.map(clearanceDto),
    canClose: !current && owed.owed <= 0,
    // should never happen (a challan made at the very moment it was closed): shown in red
    closedButOwes: Boolean(current) && owed.owed > 0,
  };
};

// Lists for the Clearance tab:
//   waiting: students marked Left school / Transferred at this campus whose account is still open
//   closed : accounts closed at this campus (newest first)
const listClearances = async ({ campusId, view = 'waiting', q, limit = 200 }) => {
  const text = String(q ?? '').trim();
  const studentWhere = text ? { [Op.or]: [{ full_name: { [Op.like]: `%${text}%` } }, { gr_no: { [Op.like]: `%${text}%` } }] } : undefined;
  if (view === 'closed' || view === 'reopened') {
    const rows = await FeeClearance.findAll({
      where: { campus_id: campusId, status: view },
      include: [
        ...clearanceIncludes(),
        { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'], ...(studentWhere ? { where: studentWhere } : {}) },
        { model: Enrollment, as: 'enrollment', attributes: ['id', 'status', 'left_on'], include: [
          { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
          { model: Section, as: 'section', attributes: ['id', 'name'] },
          { model: AcademicSession, as: 'session', attributes: ['id', 'name'] },
        ] },
      ],
      order: [[view === 'closed' ? 'closed_at' : 'reopened_at', 'DESC']],
      limit,
    });
    return rows.map((r) => ({
      ...clearanceDto(r),
      student: { id: r.student?.id, fullName: r.student?.full_name, fatherName: r.student?.father_name, grNo: r.student?.gr_no },
      className: r.enrollment?.classGroup?.name ?? null,
      sectionName: r.enrollment?.section?.name ?? null,
      sessionName: r.enrollment?.session?.name ?? null,
      enrollmentStatus: r.enrollment?.status ?? null,
      leftOn: r.enrollment?.left_on ?? null,
    }));
  }

  // waiting: left / transferred here, account not closed
  const left = await Enrollment.findAll({
    where: { campus_id: campusId, status: { [Op.in]: LEFT } },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'], ...(studentWhere ? { where: studentWhere } : {}) },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
      { model: AcademicSession, as: 'session', attributes: ['id', 'name'] },
    ],
    order: [['left_on', 'DESC'], ['id', 'DESC']],
  });
  // a student active somewhere else (moved campus, set back) is not leaving
  const studentIds = [...new Set(left.map((e) => e.student_id))];
  const [closed, active] = await Promise.all([
    closedStudentIds(studentIds),
    studentIds.length ? Enrollment.findAll({ where: { student_id: { [Op.in]: studentIds }, status: 'active' }, attributes: ['student_id'] }) : [],
  ]);
  const stillHere = new Set(active.map((a) => a.student_id));
  const seen = new Set();
  const out = [];
  for (const e of left) {
    if (seen.has(e.student_id) || closed.has(e.student_id) || stillHere.has(e.student_id)) continue;
    seen.add(e.student_id);
    out.push(e);
    if (out.length >= limit) break;
  }
  const owed = await Promise.all(out.map((e) => owedOf(e.student_id)));
  return out.map((e, i) => ({ ...studentDto(e), owed: owed[i].owed, openChallans: owed[i].challans.length, oldDues: owed[i].oldDues }));
};

const closeAccount = async ({ campusId, studentId, note, userId }) => {
  const id = await sequelize.transaction(async (transaction) => {
    // lock the student row so two clicks cannot close twice
    await Student.findByPk(studentId, { transaction, lock: transaction.LOCK.UPDATE });
    const e = await enrollmentAt(campusId, studentId, transaction);
    if (await activeClearance(studentId, transaction)) throw new ApiError(409, 'This fee account is already closed');
    const owed = await owedOf(studentId, { transaction });
    if (owed.owed > 0) {
      const parts = owed.challans.map((c) => `${c.period}${c.campusName ? ` (${c.campusName})` : ''} Rs ${c.balance}`);
      if (owed.oldDues > 0) parts.push(`old dues Rs ${owed.oldDues}`);
      throw new ApiError(409, `Rs ${owed.owed} is still owed, so the account cannot be closed: ${parts.join('; ')}`);
    }
    const row = await FeeClearance.create({
      campus_id: campusId, student_id: studentId, enrollment_id: e.id, status: 'closed',
      note: String(note ?? '').trim().slice(0, 300) || null,
      paid_total: owed.paidTotal, last_month: owed.lastMonth,
      closed_by: userId, closed_at: new Date(),
    }, { transaction });
    return row.id;
  });
  return clearanceDto(await FeeClearance.findByPk(id, { include: clearanceIncludes() }));
};

const reopenAccount = async ({ campusId, clearanceId, reason, userId }) => {
  const text = String(reason ?? '').trim();
  if (!text) throw new ApiError(422, 'Write why the account is reopened');
  const row = await FeeClearance.findOne({ where: { id: clearanceId, campus_id: campusId } });
  if (!row) throw new ApiError(404, 'Clearance not found');
  if (row.status !== 'closed') throw new ApiError(409, 'This account is already open');
  await row.update({ status: 'reopened', reopened_by: userId, reopened_at: new Date(), reopen_reason: text.slice(0, 300) });
  return clearanceDto(await FeeClearance.findByPk(row.id, { include: clearanceIncludes() }));
};

// ── Students who left: SLC status (the administration's report) ─────────────
// One row per student marked Left school / Transferred at this campus (latest such enrollment;
// a student active anywhere again is left out): fees owed at every campus, library (books out,
// unpaid fines), the fee account (closed or open) and the school leaving certificate:
//   issued  = a live leaving certificate (title / design name "leaving" / SLC, not withdrawn)
//   ready   = fee account closed, nothing owed, library clear: the SLC can be issued
//   blocked = anything else, with the reasons
const SLC_RE = /leaving|\bSLC\b/i;
const leaversReport = async ({ campusId, status = 'all', q, from, to, limit = 500 }) => {
  const { clearanceOf } = require('../../library/services/library.service');
  const text = String(q ?? '').trim();
  const studentWhere = text ? { [Op.or]: [{ full_name: { [Op.like]: `%${text}%` } }, { gr_no: { [Op.like]: `%${text}%` } }] } : undefined;
  const where = { campus_id: campusId, status: { [Op.in]: LEFT } };
  if (from || to) where.left_on = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
  const left = await Enrollment.findAll({
    where,
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'], ...(studentWhere ? { where: studentWhere } : {}) },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
      { model: AcademicSession, as: 'session', attributes: ['id', 'name'] },
    ],
    order: [['left_on', 'DESC'], ['id', 'DESC']],
  });
  const ids = [...new Set(left.map((e) => e.student_id))];
  if (!ids.length) return { rows: [], totals: { all: 0, blocked: 0, ready: 0, issued: 0, owed: 0 } };
  const [active, clearances, slcItems] = await Promise.all([
    Enrollment.findAll({ where: { student_id: { [Op.in]: ids }, status: 'active' }, attributes: ['student_id'], raw: true }),
    FeeClearance.findAll({ where: { student_id: { [Op.in]: ids }, status: 'closed' }, attributes: ['student_id', 'closed_at'], raw: true }),
    CardIssueItem.findAll({
      where: { student_id: { [Op.in]: ids }, status: 'issued' },
      attributes: ['student_id', 'code'],
      include: [{
        model: CardIssue, as: 'issue', required: true, attributes: ['id', 'title', 'issue_date'], where: { kind: 'certificate', status: 'issued' },
        include: [{ model: CardTemplate, as: 'template', attributes: ['id', 'name'] }],
      }],
    }),
  ]);
  const stillHere = new Set(active.map((a) => a.student_id));
  const closedOn = new Map(clearances.map((c) => [c.student_id, c.closed_at]));
  // the discipline account closed by the Chief Proctor (null = before step 62: not required)
  const disciplineClosed = await require('../../discipline/services/discipline.service').closedStudentIds(ids);
  const slcOf = new Map();
  for (const it of slcItems) {
    if (!SLC_RE.test(`${it.issue.title} ${it.issue.template?.name ?? ''}`)) continue;
    const prev = slcOf.get(it.student_id);
    if (!prev || String(it.issue.issue_date) > String(prev.issuedOn)) slcOf.set(it.student_id, { code: it.code, title: it.issue.title, issuedOn: it.issue.issue_date, issueId: it.issue.id });
  }
  // signed by the Principal (or the Super Admin)? Until then it cannot be printed or reach the student
  if (slcOf.size) {
    const { issuesSigned } = require('../../signatures/services/signatures.service');
    const signed = await issuesSigned([...slcOf.values()].map((x) => ({ id: x.issueId, kind: 'certificate' })));
    for (const x of slcOf.values()) x.signed = signed.has(x.issueId);
  }
  const seen = new Set();
  const people = [];
  for (const e of left) {
    if (seen.has(e.student_id) || stillHere.has(e.student_id)) continue;
    seen.add(e.student_id);
    people.push(e);
  }
  const rows = [];
  for (const e of people) {
    const [owed, library] = await Promise.all([owedOf(e.student_id), clearanceOf(e.student_id)]);
    const closed = closedOn.has(e.student_id);
    const slc = slcOf.get(e.student_id) ?? null;
    const reasons = [];
    if (owed.owed > 0) reasons.push(`Fees owed Rs ${owed.owed}`);
    else if (!closed) reasons.push('Fee account not closed');
    if (library.books) reasons.push(`${library.books} library book(s) not returned`);
    if (library.fines > 0) reasons.push(`Library fine Rs ${library.fines}`);
    if (disciplineClosed && !disciplineClosed.has(e.student_id)) reasons.push('Discipline account not closed');
    const state = slc ? 'issued' : reasons.length ? 'blocked' : 'ready';
    rows.push({
      ...studentDto(e),
      reason: e.status_reason ?? null,
      owed: owed.owed, openChallans: owed.challans.length, oldDues: owed.oldDues,
      library,
      feeAccount: closed ? { closed: true, closedAt: closedOn.get(e.student_id) } : { closed: false },
      disciplineAccount: disciplineClosed ? { closed: disciplineClosed.has(e.student_id) } : null,
      slc,
      state,
      reasons,
    });
  }
  const totals = {
    all: rows.length,
    blocked: rows.filter((r) => r.state === 'blocked').length,
    ready: rows.filter((r) => r.state === 'ready').length,
    issued: rows.filter((r) => r.state === 'issued').length,
    owed: money(rows.reduce((t, r) => t + r.owed, 0)),
  };
  const shown = status === 'all' ? rows : rows.filter((r) => r.state === status);
  return { rows: shown.slice(0, limit), totals };
};

module.exports = {
  owedOf, activeClearance, closedStudentIds, clearanceStatus, listClearances, closeAccount, reopenAccount, leaversReport,
};
