const { Op } = require('sequelize');
const {
  Enrollment, FeeStructure, FeeChallan, FeeChallanItem, FeeHead, StudentFeeItem,
  Student, StudentContact, ClassGroup, Section, FeePayment, User, sequelize, FeeOpeningBalance, FinanceAccount, Campus,
} = require('../../../models');
const { concessionsForMonth } = require('./concessions.service');
const { concessionLines } = require('../utils/concessionLines');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const { olderOf, collectScope, classOf } = require('../utils/movedOn');
const {
  money, periodLabel, periodIndex, challanNoFor, buildDueDate, OPEN, statusFor,
  getFeeSettings, fineDueOn, localToday,
} = require('../utils/feeMath');

// ── Challans ─────────────────────────────────────────────────────────────────────
// One challan per student per month and challan GROUP (step 67): the main fee challan (group '')
// and, for fee heads given a group (Transport, Examination, Fines …), a separate challan each. Its lines (fee_challan_items, by `kind`):
//   fee         a fee head charged (monthly heads every month; yearly heads once per session;
//               one-time heads (fines) once: a student's own amount on the next challan only)
//   concession  the student's discount (negative)
//   arrears     the unpaid balance of an earlier challan, carried into this one; that earlier
//               challan becomes `carried` (pay the newest one)
//   fine        the campus's late fine, added once when an overdue challan is paid or carried
// total_amount = sum of the lines; paid_amount = sum of its non-voided payments.

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || null : null);

// Plain challan for the API: amounts as numbers, balance, overdue flag and the fine it would get today.
const challanDto = (challan, settings, today = localToday()) => {
  const c = challan.toJSON ? challan.toJSON() : challan;
  const items = (c.items ?? []).map((i) => ({
    id: i.id,
    kind: i.kind ?? 'fee',
    feeHeadId: i.fee_head_id,
    label: i.label ?? i.feeHead?.name ?? 'Fee',
    amount: money(i.amount),
    // the fee head's category: decides the slip of an "individual" print (utils/challanParts.js)
    category: i.feeHead?.category ?? null,
  }));
  const payments = (c.payments ?? []).map((p) => ({
    id: p.id,
    receiptNo: p.receipt_no,
    amount: money(p.amount),
    // the slip it paid (fees | facilities | fines); null = the whole challan
    part: p.challan_part ?? null,
    paymentDate: p.payment_date,
    method: p.method,
    referenceNo: p.reference_no,
    notes: p.notes,
    receivedById: p.received_by ?? null,
    receivedByName: userName(p.receivedByUser),
    accountId: p.account_id,
    accountName: p.account ? [p.account.bank_name, p.account.name].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ') : null,
    accountNo: p.account?.account_no ?? null,
    accountType: p.account?.type ?? null,
    createdAt: p.createdAt,
    voided: Boolean(p.voided_at),
    voidedAt: p.voided_at,
    voidReason: p.void_reason,
    voidedByName: userName(p.voidedByUser),
  }));
  const total = money(c.total_amount);
  const paid = money(c.paid_amount);
  const open = OPEN.includes(c.status);
  const enr = c.enrollment;
  return {
    id: c.id,
    challanNo: c.challan_no,
    enrollmentId: c.enrollment_id,
    sessionId: c.session_id,
    month: c.month,
    year: c.year,
    // '' = the main fee challan; else its own challan (Transport, Examination, Fines …, step 67)
    group: c.challan_group || '',
    period: periodLabel(c.month, c.year),
    dueDate: c.due_date,
    total,
    paid,
    balance: open ? money(total - paid) : 0,
    status: c.status,
    isOverdue: open && c.due_date < today,
    pendingFine: settings ? fineDueOn(c, items, settings, today) : 0,
    fineWaived: Boolean(c.fine_waived),
    carriedToChallanNo: c.carriedTo?.challan_no ?? null,
    familyNo: c.family_no ?? null,
    bankAccounts: c.bank_accounts ?? null,
    createdAt: c.createdAt,
    items,
    payments,
    student: enr?.student ? {
      id: enr.student.id,
      fullName: enr.student.full_name,
      fatherName: enr.student.father_name,
      grNo: enr.student.gr_no,
      // printed on designed challans / receipts (Cards & certificates → Printouts)
      photoUrl: enr.student.photo_url ?? null,
      dateOfBirth: enr.student.date_of_birth ?? null,
      address: enr.student.address ?? null,
      contacts: (enr.student.contacts ?? [])
        .map((x) => ({ id: x.id, label: x.label, name: x.name, phone: x.phone, isPrimary: Boolean(x.is_primary) }))
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
    } : undefined,
    class: enr ? {
      classGroupId: enr.class_group_id,
      className: enr.classGroup?.name ?? null,
      sectionId: enr.section_id,
      sectionName: enr.section?.name ?? null,
      classNo: enr.class_no,
    } : undefined,
  };
};

// An old due: a challan of a session the student moved on from, collected on the CURRENT enrollment
// (utils/movedOn.js). Shown under the student's class of today; `billedClass` / `billedEnrollmentId`
// = what it was billed for (its print), `fromSession` = the old session.
const oldDueDto = (challan, settings, { old, current }, campusId, today = localToday()) => {
  const dto = challanDto(challan, settings, today);
  return {
    ...dto,
    enrollmentId: current.id,
    billedEnrollmentId: old.id,
    class: classOf(current),
    billedClass: classOf(old),
    fromSession: old.session?.name ?? 'the old session',
    campusId: old.campus_id,
    campusName: old.campus?.name ?? null,
    otherCampus: old.campus_id !== campusId,
  };
};

const detailIncludes = ({ withContacts = false } = {}) => [
  {
    model: Enrollment, as: 'enrollment',
    include: [
      {
        model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'photo_url', 'date_of_birth', 'address'],
        include: withContacts ? [{ model: StudentContact, as: 'contacts', attributes: ['id', 'label', 'name', 'phone', 'is_primary', 'gender'] }] : [],
      },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
  },
  { model: FeeChallanItem, as: 'items', include: [{ model: FeeHead, as: 'feeHead', attributes: ['id', 'name', 'frequency', 'category'] }] },
  {
    model: FeePayment, as: 'payments',
    include: [
      { model: User, as: 'receivedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
      { model: User, as: 'voidedByUser', attributes: ['id', 'first_name', 'last_name', 'username'] },
      // the account the money went into (shown on the receipt and in the history)
      { model: FinanceAccount, as: 'account', attributes: ['id', 'name', 'type', 'bank_name', 'account_no'] },
    ],
  },
  { model: FeeChallan, as: 'carriedTo', attributes: ['id', 'challan_no'] },
];

const ITEM_ORDER = { fee: 0, concession: 1, arrears: 2, fine: 3 };
const sortItems = (dto) => {
  dto.items.sort((a, b) => ITEM_ORDER[a.kind] - ITEM_ORDER[b.kind] || a.id - b.id);
  dto.payments.sort((a, b) => a.id - b.id);
  return dto;
};

const findChallan = async (challanId, campusId, options = {}) => {
  const challan = await FeeChallan.findOne({
    where: { id: challanId, campus_id: campusId },
    include: detailIncludes(options),
    transaction: options.transaction,
  });
  if (!challan) throw new ApiError(404, 'Fee challan not found');
  return challan;
};

// Kept for older callers: the challan model with its relations.
const getChallanById = (challanId, campusId) => findChallan(challanId, campusId);

const getChallanDetail = async (challanId, campusId) => {
  const [challan, settings] = await Promise.all([
    findChallan(challanId, campusId, { withContacts: true }),
    getFeeSettings(campusId),
  ]);
  return { challan: sortItems(challanDto(challan, settings)), settings };
};

// ── List ─────────────────────────────────────────────────────────────────────────
// status 'overdue' = open (unpaid / partial) and past its due date.
// collect (Collect fee): what is collected in this session. Students who moved on to another session
// are left out, and the open challans of the old session of the students who are here now come in
// (oldDueDto). Without it = the challans made in the session (the Challans page: history too).
const listChallans = async ({
  campusId, sessionId, classGroupId, sectionId, enrollmentId, enrollmentIds, status, month, year, search, familyNo, group, collect = false, page = 1, limit = 20,
}) => {
  const today = localToday();
  const scope = collect ? await collectScope({ campusId, sessionId, classGroupId, sectionId }) : null;
  const where = scope
    ? { [Op.and]: [{ [Op.or]: [
      { campus_id: campusId, session_id: sessionId, enrollment_id: scope.own },
      { enrollment_id: [...scope.old.keys()], status: { [Op.in]: OPEN } },
    ] }] }
    : { campus_id: campusId, session_id: sessionId };
  if (status === 'overdue') {
    where.status = { [Op.in]: OPEN };
    where.due_date = { [Op.lt]: today };
  } else if (status === 'open') {
    where.status = { [Op.in]: OPEN };
  } else if (status) {
    where.status = status;
  }
  if (month) where.month = month;
  if (year) where.year = year;
  if (enrollmentId) where.enrollment_id = enrollmentId;
  else if (enrollmentIds?.length) where.enrollment_id = enrollmentIds;
  if (familyNo) where.family_no = familyNo;
  // group: 'main' = the main fee challans, a name = that group's challans, none = all
  if (group) where.challan_group = group === 'main' ? '' : group;
  // search = a student's name, GR No or father's name, or the challan no (Challans page "Student")
  if (search) {
    const text = String(search).trim().replace(/^(mr|miss)\.?\s+/i, '');
    const like = { [Op.like]: `%${text}%` };
    const students = await Student.findAll({
      where: { [Op.or]: [{ full_name: like }, { gr_no: like }, { father_name: like }] }, attributes: ['id'], raw: true,
    });
    const enrollments = students.length
      ? await Enrollment.findAll({ where: { student_id: students.map((x) => x.id), ...(scope ? {} : { campus_id: campusId, session_id: sessionId }) }, attributes: ['id'], raw: true })
      : [];
    const anyOf = [{ challan_no: { [Op.like]: `%${String(search).trim()}%` } }];
    if (enrollments.length) anyOf.push({ enrollment_id: enrollments.map((e) => e.id) });
    where[Op.and] = [...(where[Op.and] ?? []), { [Op.or]: anyOf }];
  }

  const enrollmentWhere = {};
  // collect: the class of TODAY was already applied (collectScope)
  if (classGroupId && !scope) enrollmentWhere.class_group_id = classGroupId;
  if (sectionId && !scope) enrollmentWhere.section_id = sectionId;

  const includes = detailIncludes();
  includes[0] = {
    ...includes[0],
    where: enrollmentWhere,
    required: true,
    include: [
      includes[0].include[0],
      includes[0].include[1],
      includes[0].include[2],
    ],
  };

  const settings = await getFeeSettings(campusId);
  // Two steps: the page of challan ids (only one-to-one joins, so LIMIT and the class order work),
  // then those challans with their items and payments. One query with LIMIT plus the one-to-many
  // joins makes Sequelize sort outside its sub-query, where enrollment.class_no does not exist.
  const enr = includes[0];
  const { count, rows: page1 } = await FeeChallan.findAndCountAll({
    where,
    attributes: ['id'],
    include: [{
      model: enr.model, as: enr.as, where: enr.where, required: true, attributes: [],
      include: enr.include.map((i) => ({ ...i, attributes: [] })),
    }],
    distinct: true,
    order: [
      ['year', 'DESC'], ['month', 'DESC'],
      [{ model: Enrollment, as: 'enrollment' }, { model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'],
      [{ model: Enrollment, as: 'enrollment' }, { model: Section, as: 'section' }, 'name', 'ASC'],
      [{ model: Enrollment, as: 'enrollment' }, 'class_no', 'ASC'],
      ['id', 'ASC'],
    ],
    limit,
    offset: (page - 1) * limit,
  });
  const ids = page1.map((r) => r.id);
  const found = ids.length ? await FeeChallan.findAll({ where: { id: ids }, include: detailIncludes() }) : [];
  const byId = new Map(found.map((r) => [r.id, r]));
  const rows = ids.map((id) => byId.get(id)).filter(Boolean);
  // Families across campuses: the other campus's challans of these families (printed together)
  const familyNos = familyNo ? [] : [...new Set(rows.map((r) => r.family_no).filter(Boolean))];
  let familyOthers = [];
  if (familyNos.length) {
    const others = await FeeChallan.findAll({
      where: { session_id: sessionId, family_no: familyNos, campus_id: { [Op.ne]: campusId }, status: { [Op.ne]: 'cancelled' } },
      include: [...detailIncludes(), { model: Campus, as: 'campus', attributes: ['id', 'name'] }],
    });
    const settingsOf = new Map();
    for (const id of new Set(others.map((o) => o.campus_id))) settingsOf.set(id, await getFeeSettings(id));
    familyOthers = others.map((o) => ({ ...sortItems(challanDto(o, settingsOf.get(o.campus_id), today)), campusId: o.campus_id, campusName: o.campus?.name ?? null }));
  }
  const settingsOf = new Map([[campusId, settings]]);
  const data = [];
  for (const r of rows) {
    const due = scope?.old.get(r.enrollment_id);
    if (!settingsOf.has(r.campus_id)) settingsOf.set(r.campus_id, await getFeeSettings(r.campus_id));
    data.push(sortItems(due ? oldDueDto(r, settingsOf.get(r.campus_id), due, campusId, today) : challanDto(r, settings, today)));
  }
  return { data, total: count, page, limit, familyOthers };
};

// ── Fine (shared with payments) ──────────────────────────────────────────────────
// Adds the late fine to an open, overdue challan if it is due. Returns the amount added (0 if none).
const applyFineIfDue = async (challan, settings, transaction, today = localToday()) => {
  const items = challan.items ?? await FeeChallanItem.findAll({ where: { challan_id: challan.id }, transaction });
  const fine = fineDueOn(challan, items, settings, today);
  if (!fine) return 0;
  await FeeChallanItem.create({
    challan_id: challan.id, fee_head_id: null, kind: 'fine', label: 'Late fine', amount: fine,
  }, { transaction });
  challan.total_amount = money(money(challan.total_amount) + fine);
  challan.status = statusFor(challan.total_amount, challan.paid_amount);
  await challan.save({ transaction });
  return fine;
};

// ── Generate ─────────────────────────────────────────────────────────────────────
// Monthly challans for the active enrollments of a campus + session (optionally one class /
// section / student). Per student: the class's fee heads (section amounts override the class
// default), yearly heads only if not charged yet this session, their concessions, and the unpaid
// balance of every earlier open challan as arrears (late fine added first if due). Safe to re-run:
// students who already have a challan for that month are skipped; a cancelled one is rebuilt.
// A promoted student: the open challans (and unbilled old dues) of the old session come in as
// arrears too, and a fee already billed for the month on the old enrollment is not charged again.
// classGroupIds: several classes at once; feeHeadIds: only these fee heads are charged this time
// (the rest of the class's amounts stay set for later months).
// The bank account(s) to print on new challans: the ids chosen in Generate challans (must be active
// bank accounts of the campus), or, when none were sent, the accounts ticked "Print on fee challans"
// in Cash & bank (else the default bank). A copy (bank, title, number) is stored on each challan.
const challanBankSnapshot = async (campusId, bankAccountIds) => {
  const auto = !Array.isArray(bankAccountIds);
  // the campus's own bank accounts and the ones for all campuses (own first)
  const where = { [Op.or]: [{ campus_id: campusId }, { campus_id: null }], type: 'bank', is_active: true };
  if (!auto) {
    if (!bankAccountIds.length) return [];
    where.id = bankAccountIds;
  }
  let accounts = await FinanceAccount.findAll({ where, order: [[sequelize.literal('campus_id IS NULL'), 'ASC'], ['is_default', 'DESC'], ['id', 'ASC']] });
  if (!auto && accounts.length !== new Set(bankAccountIds).size) {
    throw new ApiError(422, 'A chosen bank account is not an active bank account of this campus');
  }
  if (auto) {
    const marked = accounts.filter((a) => a.on_challan);
    accounts = marked.length ? marked : accounts.slice(0, 1);
  }
  return accounts.map((a) => ({
    accountId: a.id, bankName: a.bank_name || a.name || '', accountTitle: a.bank_name ? a.name : '', accountNo: a.account_no ?? '',
  }));
};

// Why nothing can be billed: after promotion the old session's enrollments are "Session completed"
// and the students' fees go on their enrollment of the new session, so say where they are now.
const noStudentsReason = async (enrollmentWhere) => {
  const [rows] = await sequelize.query(
    `SELECT s.name AS session_name, COUNT(*) AS n
       FROM enrollments old
       JOIN enrollments cur ON cur.student_id = old.student_id AND cur.status = 'active' AND cur.session_id <> old.session_id
       JOIN academic_sessions s ON s.id = cur.session_id
      WHERE old.campus_id = :campusId AND old.session_id = :sessionId AND old.status = 'completed'
        ${enrollmentWhere.class_group_id ? 'AND old.class_group_id IN (:classes)' : ''}
        ${enrollmentWhere.section_id ? 'AND old.section_id = :sectionId' : ''}
        ${enrollmentWhere.id ? 'AND old.id = :enrollmentId' : ''}
      GROUP BY s.id, s.name ORDER BY n DESC`,
    {
      replacements: {
        campusId: enrollmentWhere.campus_id,
        sessionId: enrollmentWhere.session_id,
        classes: [].concat(enrollmentWhere.class_group_id ?? []),
        sectionId: enrollmentWhere.section_id ?? null,
        enrollmentId: enrollmentWhere.id ?? null,
      },
    },
  );
  if (!rows.length) return 'No active students found for this selection';
  const names = rows.map((r) => r.session_name).join(' / ');
  const total = rows.reduce((t, r) => t + Number(r.n), 0);
  return `These students were promoted (${total} student${total === 1 ? '' : 's'}): their session here is completed and their fees now go on their ${names} enrollment. Switch the session in the sidebar to ${names} to make their challans.`;
};

// separate (step 67, default true): heads with a challan group (Transport, Examination, Fines …)
// go on a challan of their own (own number, payments, arrears); false = everything on the main one.
const generateChallans = async ({ campusId, sessionId, classGroupId, classGroupIds, sectionId, enrollmentId, month, year, feeHeadIds, bankAccountIds, separate = true }) => {
  const banks = await challanBankSnapshot(campusId, bankAccountIds);
  const today = localToday();
  const enrollmentWhere = { campus_id: campusId, session_id: sessionId, status: 'active' };
  if (classGroupId) enrollmentWhere.class_group_id = classGroupId;
  if (classGroupIds?.length) enrollmentWhere.class_group_id = classGroupIds;
  if (sectionId) enrollmentWhere.section_id = sectionId;
  if (enrollmentId) enrollmentWhere.id = enrollmentId;
  const onlyHeads = feeHeadIds?.length ? new Set(feeHeadIds.map(Number)) : null;

  const found = await Enrollment.findAll({ where: enrollmentWhere });
  if (!found.length) {
    throw new ApiError(404, await noStudentsReason(enrollmentWhere));
  }
  // a student whose fee account is closed (fee clearance for the SLC) gets no new challan
  const { closedStudentIds } = require('./feeClearance.service');
  const closed = await closedStudentIds([...new Set(found.map((e) => e.student_id))]);
  const enrollments = found.filter((e) => !closed.has(e.student_id));
  const skippedClosed = found.length - enrollments.length;
  if (!enrollments.length) {
    throw new ApiError(409, 'The fee account of every chosen student is closed (fee clearance): reopen it to bill them');
  }
  const ids = enrollments.map((e) => e.id);

  const [structures, concessions, settings, ownItems] = await Promise.all([
    FeeStructure.findAll({
      where: { campus_id: campusId, session_id: sessionId },
      include: [{ model: FeeHead, as: 'feeHead', where: { is_active: true } }],
    }),
    // permanent (sibling) ones follow the student; temporary ones only in their months
    concessionsForMonth([...new Set(enrollments.map((e) => e.student_id))], month, year),
    getFeeSettings(campusId),
    // Student fees: a student's own amount for a head (0 = not charged)
    StudentFeeItem.findAll({
      where: { campus_id: campusId, session_id: sessionId, enrollment_id: { [Op.in]: ids } },
      include: [{ model: FeeHead, as: 'feeHead', where: { is_active: true } }],
    }),
  ]);
  // the old (completed) enrollments of the same students, whose dues come along
  const older = await olderOf(enrollments);
  const settingsOf = new Map([[campusId, settings]]);
  for (const o of [...older.values()].flat()) {
    if (!settingsOf.has(o.campus_id)) settingsOf.set(o.campus_id, await getFeeSettings(o.campus_id));
  }
  const headById = new Map(structures.map((s) => [s.fee_head_id, s.feeHead]));
  for (const o of ownItems) headById.set(o.fee_head_id, o.feeHead);
  // the challan a head goes on ('' = main)
  const groupOf = (headId) => (separate ? headById.get(headId)?.challan_group || '' : '');

  // Yearly / one-time heads already charged this session (on any challan that is not cancelled):
  // their CLASS amount is charged once per student and session. A student's own amount on a
  // one-time head is charged once (student_fee_items.charged_challan_id), see below.
  const yearlyHeadIds = [...headById.values()].filter((h) => h.frequency === 'yearly' || h.frequency === 'once').map((h) => h.id);
  const chargedYearly = new Set();
  if (yearlyHeadIds.length) {
    const charged = await FeeChallanItem.findAll({
      where: { kind: 'fee', fee_head_id: { [Op.in]: yearlyHeadIds } },
      include: [{
        model: FeeChallan, as: 'challan', required: true, attributes: ['enrollment_id'],
        where: { session_id: sessionId, enrollment_id: { [Op.in]: ids }, status: { [Op.ne]: 'cancelled' } },
      }],
    });
    for (const i of charged) chargedYearly.add(`${i.challan.enrollment_id}-${i.fee_head_id}`);
  }

  const target = periodIndex(month, year);
  let created = 0;
  const made = []; // the parents are told after the save (messages)
  let skippedExisting = 0;
  let skippedNoStructure = 0;
  let carried = 0;
  const byGroup = {}; // { 'Main fee': n, Transport: n } challans made

  await sequelize.transaction(async (transaction) => {
    for (const enrollment of enrollments) {
      // this month's challans of the student, by group
      const monthChallans = await FeeChallan.findAll({
        where: { enrollment_id: enrollment.id, session_id: sessionId, month, year },
        include: [{ model: FeeChallanItem, as: 'items', attributes: ['kind', 'fee_head_id'] }],
        transaction,
      });
      // the same month billed on the old enrollment, before the promotion
      const oldIds = (older.get(enrollment.id) ?? []).map((o) => o.id);
      const oldMonth = oldIds.length ? await FeeChallan.findAll({
        where: { enrollment_id: oldIds, month, year, status: { [Op.ne]: 'cancelled' } },
        include: [{ model: FeeChallanItem, as: 'items', attributes: ['kind', 'fee_head_id'], include: [{ model: FeeHead, as: 'feeHead', attributes: ['id', 'name'] }] }],
        transaction,
      }) : [];
      const existingOf = new Map(monthChallans.map((c) => [c.challan_group ?? '', c]));
      const live = monthChallans.filter((c) => c.status !== 'cancelled');
      const isLive = (g) => live.some((c) => (c.challan_group ?? '') === g);
      // a head already billed this month on a challan that stands is never charged twice
      const billedHere = new Map();
      for (const c of live) for (const i of c.items) if (i.kind === 'fee' && i.fee_head_id) billedHere.set(i.fee_head_id, c.challan_group ?? '');

      // Fee heads: class default, then section override, then the student's own amount.
      const byHead = new Map();
      for (const s of structures) {
        if (s.class_group_id === enrollment.class_group_id && s.section_id === null) byHead.set(s.fee_head_id, s);
      }
      for (const s of structures) {
        if (s.class_group_id === enrollment.class_group_id && s.section_id === enrollment.section_id) byHead.set(s.fee_head_id, s);
      }
      const classDueDay = byHead.size ? Math.min(...[...byHead.values()].map((s) => s.due_day)) : 10;
      for (const o of ownItems) {
        if (o.enrollment_id !== enrollment.id) continue;
        // a one-time amount already charged on a challan is never fetched again
        if (!(money(o.amount) > 0) || (o.feeHead.frequency === 'once' && o.charged_challan_id)) { byHead.delete(o.fee_head_id); continue; }
        const base = byHead.get(o.fee_head_id);
        byHead.set(o.fee_head_id, { fee_head_id: o.fee_head_id, feeHead: o.feeHead, amount: o.amount, due_day: base?.due_day ?? classDueDay, own: o });
      }
      // fee heads belong to a campus: a student who moved campus matches them by name
      const plain = (h) => String(h?.name ?? '').trim().toLowerCase();
      const oldBilled = [];
      for (const c of oldMonth) {
        for (const i of c.items) {
          if (i.kind !== 'fee' || !i.fee_head_id) continue;
          const headId = byHead.has(i.fee_head_id) ? i.fee_head_id : [...byHead.values()].find((s) => plain(s.feeHead) === plain(i.feeHead))?.fee_head_id;
          if (!headId || billedHere.has(headId)) continue;
          billedHere.set(headId, '');
          oldBilled.push({ fee_head_id: headId, owner: `#${c.id}` });
        }
      }
      const applicable = [...byHead.values()].filter((s) =>
        (!onlyHeads || onlyHeads.has(s.fee_head_id))
        && !billedHere.has(s.fee_head_id)
        && (s.own?.feeHead?.frequency === 'once' // the student's own one-time amount (not charged yet)
          || (s.feeHead.frequency !== 'yearly' && s.feeHead.frequency !== 'once')
          || !chargedYearly.has(`${enrollment.id}-${s.fee_head_id}`)));

      // the groups this run makes: every group whose challan does not stand already
      const feeLines = applicable
        .map((s) => ({ fee_head_id: s.fee_head_id, kind: 'fee', label: null, amount: money(s.amount), owner: groupOf(s.fee_head_id) }))
        .filter((l) => !isLive(l.owner))
        // main fee first, then the groups by name: the order the challans are made (concession sync too)
        .sort((a, b) => (a.owner === b.owner ? 0 : a.owner === '' ? -1 : b.owner === '' ? 1 : a.owner.localeCompare(b.owner)));
      // the concessions are worked out ONCE over the month's fee lines, also those already billed
      // (first, so they keep their share), then split over the challans
      const billedLines = [...live.flatMap((c) => c.items.filter((i) => i.kind === 'fee').map((i) => ({
        fee_head_id: i.fee_head_id, amount: 0, owner: `#${c.id}`,
      }))), ...oldBilled.map((b) => ({ ...b, amount: 0 }))];
      for (const bl of billedLines) {
        const s = byHead.get(bl.fee_head_id);
        bl.amount = s ? money(s.amount) : 0;
      }
      const discountLines = concessionLines([...billedLines, ...feeLines], concessions.filter((c) => c.student_id === enrollment.student_id), headById)
        .filter((l) => !String(l.owner).startsWith('#'));

      // Earlier open challans: fine if due, then carry their balance in (into the challan of their
      // own group; everything into the main one when not separate). After promotion also the ones of
      // the old session (their own campus's fine rules)
      const earlier = (await FeeChallan.findAll({
        where: { enrollment_id: [enrollment.id, ...oldIds], status: { [Op.in]: OPEN } },
        include: [{ model: FeeChallanItem, as: 'items' }],
        transaction,
      })).filter((c) => periodIndex(c.month, c.year) < target);
      const arrearsLines = [];
      for (const old of earlier) {
        const into = separate ? old.challan_group ?? '' : '';
        if (isLive(into)) continue; // that group's challan of this month stands: it stays there
        await applyFineIfDue(old, settingsOf.get(old.campus_id) ?? settings, transaction, today);
        const balance = money(money(old.total_amount) - money(old.paid_amount));
        if (balance > 0) {
          arrearsLines.push({
            old, line: { fee_head_id: null, kind: 'arrears', label: `Arrears: ${periodLabel(old.month, old.year)} (${old.challan_no})`, amount: balance, owner: into },
          });
        }
      }

      // Old dues from before the software (Fee setup → Opening balance), once, on the main challan.
      const openings = isLive('') ? [] : (await FeeOpeningBalance.findAll({
        where: { enrollment_id: [enrollment.id, ...oldIds], carried_challan_id: null }, transaction,
      })).filter((o) => money(o.amount) > 0);
      const openingLines = openings.map((o) => ({
        fee_head_id: null, kind: 'arrears', label: o.note ? `Previous dues (${o.note})` : 'Previous dues', amount: money(o.amount), owner: '',
      }));

      const all = [...feeLines, ...discountLines, ...openingLines, ...arrearsLines.map((a) => a.line)];
      const groups = [...new Set(all.map((l) => l.owner))].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)));
      if (!groups.length) {
        if (live.length || oldMonth.length) skippedExisting++; else skippedNoStructure++;
        continue;
      }

      for (const group of groups) {
        const lines = all.filter((l) => l.owner === group).map(({ owner, ...l }) => l); // eslint-disable-line no-unused-vars
        const mine = applicable.filter((s) => groupOf(s.fee_head_id) === group);
        const total = money(lines.reduce((sum, l) => sum + l.amount, 0));
        const dueDay = mine.length ? Math.min(...mine.map((s) => s.due_day)) : applicable.length ? Math.min(...applicable.map((s) => s.due_day)) : 10;

        let challan = existingOf.get(group); // a cancelled one of this group is rebuilt
        if (challan) {
          await FeeChallanItem.destroy({ where: { challan_id: challan.id }, transaction });
          await challan.update({
            due_date: buildDueDate(year, month, dueDay), total_amount: total, paid_amount: 0,
            status: statusFor(total, 0), fine_waived: false, carried_to_challan_id: null, bank_accounts: banks,
          }, { transaction });
        } else {
          challan = await FeeChallan.create({
            enrollment_id: enrollment.id,
            campus_id: campusId,
            session_id: sessionId,
            month,
            year,
            challan_group: group,
            due_date: buildDueDate(year, month, dueDay),
            total_amount: total,
            paid_amount: 0,
            status: statusFor(total, 0),
            bank_accounts: banks,
          }, { transaction });
          await challan.update({ challan_no: challanNoFor(challan.id) }, { transaction });
        }
        await FeeChallanItem.bulkCreate(lines.map((l) => ({ ...l, challan_id: challan.id })), { transaction });
        if (group === '') for (const o of openings) await o.update({ carried_challan_id: challan.id }, { transaction });
        for (const { old, line } of arrearsLines) {
          if (line.owner !== group) continue;
          await old.update({ status: 'carried', carried_to_challan_id: challan.id }, { transaction });
          carried++;
        }
        for (const s of mine) {
          if (s.feeHead.frequency === 'yearly' || s.feeHead.frequency === 'once') chargedYearly.add(`${enrollment.id}-${s.fee_head_id}`);
          if (s.own && s.feeHead.frequency === 'once') await s.own.update({ charged_challan_id: challan.id }, { transaction });
        }
        const label = group || 'Main fee';
        byGroup[label] = (byGroup[label] ?? 0) + 1;
        made.push(challan.id);
        created++;
      }
    }
  });

  if (made.length) tell('challansMade', made);

  return { created, skippedExisting, skippedNoStructure, skippedClosed, carried, byGroup, totalEnrollments: enrollments.length };
};

// ── Cancel ───────────────────────────────────────────────────────────────────────
// Only a challan with no (non-voided) payment. Challans whose balance it carried become open again.
const cancelChallan = async (challanId, campusId) => sequelize.transaction(async (transaction) => {
  const challan = await FeeChallan.findOne({ where: { id: challanId, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
  if (!challan) throw new ApiError(404, 'Fee challan not found');
  if (challan.status === 'cancelled') throw new ApiError(409, 'This challan is already cancelled');
  if (challan.status === 'carried') {
    const to = await FeeChallan.findByPk(challan.carried_to_challan_id, { transaction });
    throw new ApiError(409, `Its balance was carried into ${to?.challan_no ?? 'a later challan'}: cancel that one first`);
  }
  if (money(challan.paid_amount) > 0) {
    throw new ApiError(409, 'This challan has payments: void them first');
  }
  const carriedIn = await FeeChallan.findAll({ where: { carried_to_challan_id: challan.id }, transaction });
  for (const old of carriedIn) {
    await old.update({ status: statusFor(old.total_amount, old.paid_amount), carried_to_challan_id: null }, { transaction });
  }
  // old dues it carried are free again (the next challan picks them up)
  await FeeOpeningBalance.update({ carried_challan_id: null }, { where: { carried_challan_id: challan.id }, transaction });
  // one-time amounts (fines) it charged are free again: the next challan charges them
  await StudentFeeItem.update({ charged_challan_id: null }, { where: { charged_challan_id: challan.id }, transaction });
  await challan.update({ status: 'cancelled' }, { transaction });
  return challan;
});

// ── Waive the late fine ──────────────────────────────────────────────────────────
// Removes a fine already on the challan and stops one being added later.
const waiveFine = async (challanId, campusId) => sequelize.transaction(async (transaction) => {
  const challan = await FeeChallan.findOne({ where: { id: challanId, campus_id: campusId }, transaction, lock: transaction.LOCK.UPDATE });
  if (!challan) throw new ApiError(404, 'Fee challan not found');
  if (!OPEN.includes(challan.status)) throw new ApiError(409, 'Only an unpaid or part-paid challan can have its fine waived');
  const fines = await FeeChallanItem.findAll({ where: { challan_id: challan.id, kind: 'fine' }, transaction });
  const removed = money(fines.reduce((sum, f) => sum + money(f.amount), 0));
  if (fines.length) await FeeChallanItem.destroy({ where: { id: { [Op.in]: fines.map((f) => f.id) } }, transaction });
  const total = money(money(challan.total_amount) - removed);
  if (money(challan.paid_amount) > total) throw new ApiError(409, 'More has been paid than the challan without the fine');
  await challan.update({ fine_waived: true, total_amount: total, status: statusFor(total, challan.paid_amount) }, { transaction });
  return { removed };
});

module.exports = {
  listChallans, getChallanById, getChallanDetail, generateChallans, cancelChallan, waiveFine,
  applyFineIfDue, challanDto, oldDueDto, detailIncludes, sortItems,
};
