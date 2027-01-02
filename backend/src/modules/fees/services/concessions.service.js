const { Op } = require('sequelize');
const {
  StudentConcession, Enrollment, Student, ClassGroup, Section, FeeHead, FeeChallan, FeeChallanItem, User, sequelize,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, localToday, OPEN } = require('../utils/feeMath');
const { concessionLines } = require('../utils/concessionLines');
const { siblingChecks } = require('../utils/siblingCheck');
const { syncChallans } = require('./concessionSync.service');
const { movedOn, olderOf } = require('../utils/movedOn');

// Saving one also changes the challans already made that are still to be paid (concessionSync);
// a paid challan stays as it is.
// Two types:
//   permanent  = any kind (sibling, staff child, merit, need-based, medical, other). The SIBLING kind
//                only for a student with a brother / sister of the same father CNIC + father name
//                studying this session at either campus (utils/siblingCheck.js).
//                Belongs to the STUDENT: applies in every session until switched off. Rows from
//                before this rule that fail the check keep applying, shown as "Not verified".
//   temporary  = given by hand for the CURRENT month only (26 Dec 2026, user), an amount in rupees on
//                the month's monthly fees, at most what that month can still take off (temporaryRoom);
//                reason = the kind (medical, need…), a note is optional. Stops by itself after the month.
// Only whoever can create FeeConcession gives them (Campus Admin, Super Admin, School Admin).

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || null : null);
const ym = (d) => (d ? String(d).slice(0, 7) : null);
const monthDate = (v) => (v ? `${String(v).slice(0, 7)}-01` : null);
const thisMonth = () => localToday().slice(0, 7);
const monthsBetween = (a, b) => {
  const [ay, am] = a.split('-').map(Number);
  const [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
};
const MAX_TEMP_MONTHS = 12;

const stateOf = (c) => {
  if (!c.is_active) return 'off';
  if (c.duration !== 'temporary') return 'active';
  const now = thisMonth();
  if (ym(c.from_month) > now) return 'upcoming';
  if (ym(c.to_month) < now) return 'ended';
  return 'active';
};

const dto = (c, { enrollment, check } = {}) => {
  const e = enrollment ?? c.enrollment;
  return {
    id: c.id,
    enrollmentId: c.enrollment_id,
    studentId: c.student_id,
    feeHeadId: c.fee_head_id,
    feeHeadName: c.feeHead?.name ?? null,
    kind: c.kind,
    duration: c.duration,
    fromMonth: ym(c.from_month),
    toMonth: ym(c.to_month),
    state: stateOf(c),
    mode: c.mode,
    value: money(c.value),
    note: c.note,
    isActive: Boolean(c.is_active),
    approvedByName: userName(c.approvedBy),
    createdAt: c.createdAt,
    student: c.student ? { id: c.student.id, fullName: c.student.full_name, grNo: c.student.gr_no } : undefined,
    class: e ? { className: e.classGroup?.name ?? null, sectionName: e.section?.name ?? null, classNo: e.class_no } : undefined,
    // permanent (sibling) only: the CNIC + father name check, with the brothers / sisters found
    check: c.duration === 'permanent' && c.kind === 'sibling' && check ? check : null,
  };
};

const ENROLLMENT_INCLUDE = [
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
  { model: Section, as: 'section', attributes: ['id', 'name'] },
];
const includes = [
  { model: Enrollment, as: 'enrollment', include: ENROLLMENT_INCLUDE },
  { model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] },
  { model: FeeHead, as: 'feeHead', attributes: ['id', 'name'] },
  { model: User, as: 'approvedBy', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

// The concessions of the students of a campus in a session (or of one enrollment's student):
// permanent ones follow the student, so one given last session (or at the other campus) shows too.
const listConcessions = async ({ campusId, sessionId, enrollmentId, activeOnly }) => {
  const all = await Enrollment.findAll({
    where: enrollmentId ? { id: enrollmentId, campus_id: campusId } : { campus_id: campusId, session_id: sessionId },
    include: ENROLLMENT_INCLUDE,
  });
  if (enrollmentId && !all.length) return [];
  // a student promoted to another session: the concession is listed (and changed) there
  const gone = enrollmentId ? new Map() : await movedOn(all);
  const enrollments = all.filter((e) => !gone.has(e.id));
  const goneIds = [...gone.values()].map((e) => e.student_id);
  // the class shown = the student's enrollment at this campus this session (active first)
  const byStudent = new Map();
  for (const e of enrollments.sort((a, b) => Number(a.status === 'active') - Number(b.status === 'active'))) byStudent.set(e.student_id, e);
  const studentIds = [...byStudent.keys()];
  const where = enrollmentId
    ? { student_id: studentIds }
    : { [Op.or]: [{ student_id: studentIds }, { campus_id: campusId, session_id: sessionId, student_id: { [Op.notIn]: goneIds } }] };
  if (activeOnly) where.is_active = true;
  const rows = await StudentConcession.findAll({ where, include: includes, order: [['is_active', 'DESC'], ['id', 'ASC']] });
  const checks = await siblingChecks(rows.filter((c) => c.duration === 'permanent' && c.kind === 'sibling').map((c) => c.student_id), sessionId);
  return rows
    .map((c) => dto(c, { enrollment: byStudent.get(c.student_id), check: checks.get(c.student_id) }))
    .sort((a, b) => (a.class?.className ?? '').localeCompare(b.class?.className ?? '', undefined, { numeric: true }));
};

// The sibling check of one enrollment's student (the Add concession dialog shows it).
const siblingsForConcession = async ({ campusId, sessionId, enrollmentId }) => {
  const enrollment = await Enrollment.findOne({ where: { id: enrollmentId, campus_id: campusId, session_id: sessionId } });
  if (!enrollment) throw new ApiError(404, 'That student is not enrolled at this campus in this session');
  const checks = await siblingChecks([enrollment.student_id], sessionId);
  return checks.get(enrollment.student_id);
};

const checkValues = async ({ campusId, feeHeadId, mode, value }) => {
  if (mode === 'percent' && (money(value) <= 0 || money(value) > 100)) throw new ApiError(422, 'A percentage must be between 1 and 100');
  if (mode === 'fixed' && money(value) <= 0) throw new ApiError(422, 'Enter the amount off');
  if (feeHeadId) {
    const head = await FeeHead.findOne({ where: { id: feeHeadId, campus_id: campusId } });
    if (!head) throw new ApiError(422, 'That fee head does not belong to this campus');
  }
};

// The rules of each type; returns the clean { kind, from_month, to_month, note }.
const checkType = ({ duration, kind, fromMonth, toMonth, note }) => {
  if (duration === 'permanent') {
    // any kind (sibling, staff child, merit…); only the sibling kind needs the CNIC check
    return { kind: kind || 'sibling', from_month: null, to_month: null, note: note?.trim() || null };
  }
  if (kind === 'sibling') throw new ApiError(422, 'The sibling concession is permanent: choose Permanent');
  if (!fromMonth || !toMonth) throw new ApiError(422, 'Choose the first and the last month of the temporary concession');
  const span = monthsBetween(fromMonth.slice(0, 7), toMonth.slice(0, 7));
  if (span < 0) throw new ApiError(422, 'The last month cannot be before the first month');
  if (span >= MAX_TEMP_MONTHS) throw new ApiError(422, `A temporary concession is for at most ${MAX_TEMP_MONTHS} months`);
  return { kind: kind || 'other', from_month: monthDate(fromMonth), to_month: monthDate(toMonth), note: note?.trim() || null };
};

// The same student must not get the same concession twice: permanent = one per fee head ("all"
// counts as its own); temporary = no overlapping months on the same fee head.
const assertNoClash = async ({ id, studentId, duration, feeHeadId, fromMonth, toMonth }) => {
  const where = { student_id: studentId, duration, fee_head_id: feeHeadId ?? null, is_active: true };
  if (id) where.id = { [Op.ne]: id };
  if (duration === 'temporary') {
    where.from_month = { [Op.lte]: toMonth };
    where.to_month = { [Op.gte]: fromMonth };
  }
  const clash = await StudentConcession.findOne({ where });
  if (clash) {
    throw new ApiError(409, duration === 'permanent'
      ? 'This student already has a permanent concession on this fee: edit it instead'
      : `This student already has a temporary concession on this fee in these months (${ym(clash.from_month)} to ${ym(clash.to_month)}): edit it instead`);
  }
};

const assertSiblingVerified = async (studentId, sessionId) => {
  const check = (await siblingChecks([studentId], sessionId)).get(Number(studentId));
  if (!check?.verified) throw new ApiError(422, `No sibling concession: ${check?.message ?? 'the sibling check failed'}`);
};

// A temporary concession (this month): what the student owes now, this month's challan and the most
// that can still be taken off it = this month's monthly fees (tuition etc.) left after the student's
// other concessions, never more than the challan still owes (a paid part is never given back).
// No challan for the month yet = maxOff null (the concession is taken off when the challan is made).
const temporaryRoom = async ({ campusId, sessionId, enrollmentId, concessionId = null }) => {
  const enrollment = await Enrollment.findOne({ where: { id: enrollmentId, campus_id: campusId, session_id: sessionId } });
  if (!enrollment) throw new ApiError(404, 'That student is not enrolled at this campus in this session');
  const month = thisMonth();
  const [y, m] = month.split('-').map(Number);
  const olds = (await olderOf([enrollment])).get(enrollment.id) ?? []; // the old session's unpaid challans count too
  const open = await FeeChallan.findAll({ where: { enrollment_id: [enrollment.id, ...olds.map((o) => o.id)], status: { [Op.in]: OPEN } }, attributes: ['total_amount', 'paid_amount'] });
  const payableNow = money(open.reduce((sum, c) => sum + money(c.total_amount) - money(c.paid_amount), 0));
  // the month's challans: the main fee one + separate ones (transport, exam … step 67)
  const monthChallans = await FeeChallan.findAll({
    where: { enrollment_id: enrollment.id, session_id: sessionId, year: y, month: m, status: { [Op.ne]: 'cancelled' } },
    include: [{ model: FeeChallanItem, as: 'items' }],
    order: [['id', 'ASC']],
  });
  const base = { month, payableNow, challan: null, maxOff: null };
  if (!monthChallans.length) return base;
  const challan = monthChallans.find((c) => !c.challan_group) ?? monthChallans[0];
  const heads = await FeeHead.findAll({ where: { campus_id: campusId } });
  const headById = new Map(heads.map((h) => [h.id, h]));
  const feeLines = monthChallans.flatMap((c) => c.items.filter((i) => i.kind === 'fee'));
  const concessions = await concessionsForMonth([enrollment.student_id], m, y);
  const others = concessions.filter((c) => c.id !== Number(concessionId));
  const own = concessions.filter((c) => c.id === Number(concessionId));
  const offOf = (list) => money(-concessionLines(feeLines, list, headById).reduce((sum, l) => sum + money(l.amount), 0));
  const everything = { fee_head_id: null, mode: 'fixed', value: 1e12, kind: 'other' };
  const room = money(offOf([...others, everything]) - offOf(others)); // what is left of the monthly fees
  const ownNow = money(offOf([...others, ...own]) - offOf(others)); // this concession's part now (edit)
  const notCarried = monthChallans.filter((c) => c.status !== 'carried');
  const total = money(monthChallans.reduce((sum, c) => sum + money(c.total_amount), 0));
  const paid = money(monthChallans.reduce((sum, c) => sum + money(c.paid_amount), 0));
  const owes = money(notCarried.reduce((sum, c) => sum + money(c.total_amount) - money(c.paid_amount), 0));
  const maxOff = !notCarried.length ? room : Math.max(0, Math.min(room, money(owes + ownNow)));
  return {
    ...base,
    challan: {
      id: challan.id,
      challanNo: monthChallans.map((c) => c.challan_no).join(', '),
      status: notCarried.length ? challan.status : 'carried',
      total, paid, balance: notCarried.length ? owes : money(money(challan.total_amount) - money(challan.paid_amount)),
    },
    maxOff: money(maxOff),
  };
};

const assertRoom = async ({ campusId, sessionId, enrollmentId, concessionId, value }) => {
  const r = await temporaryRoom({ campusId, sessionId, enrollmentId, concessionId });
  if (r.maxOff !== null && money(value) > r.maxOff) {
    throw new ApiError(422, r.maxOff > 0
      ? `At most Rs ${r.maxOff.toLocaleString('en-PK')} can be taken off this month's challan`
      : 'Nothing more can be taken off this month\'s challan');
  }
};

const rangesOf = (c) => (c.from_month ? [{ from: ym(c.from_month), to: ym(c.to_month) }] : []);

const createConcession = async ({
  campusId, sessionId, enrollmentId, feeHeadId, kind, duration = 'permanent', fromMonth, toMonth, mode, value, note, userId,
}) => {
  const enrollment = await Enrollment.findOne({ where: { id: enrollmentId, campus_id: campusId, session_id: sessionId } });
  if (!enrollment) throw new ApiError(422, 'That student is not enrolled at this campus in this session');
  const now = (await movedOn([enrollment])).get(enrollment.id);
  if (now) throw new ApiError(409, `This student is now in ${now.classGroup?.name ?? 'the next class'} (${now.session?.name ?? 'the new session'}): give the concession there`);
  await checkValues({ campusId, feeHeadId, mode, value });
  if (duration === 'temporary') {
    // this month only, an amount on the monthly fees
    if (mode !== 'fixed') throw new ApiError(422, 'A temporary concession is an amount in rupees');
    fromMonth = thisMonth(); toMonth = thisMonth(); feeHeadId = null;
    await assertRoom({ campusId, sessionId, enrollmentId, value });
  }
  const type = checkType({ duration, kind, fromMonth, toMonth, note });
  if (duration === 'permanent' && type.kind === 'sibling') await assertSiblingVerified(enrollment.student_id, sessionId);
  await assertNoClash({ studentId: enrollment.student_id, duration, feeHeadId, fromMonth: type.from_month, toMonth: type.to_month });
  const { row, challans } = await sequelize.transaction(async (transaction) => {
    const created = await StudentConcession.create({
      campus_id: campusId, session_id: sessionId, enrollment_id: enrollmentId, student_id: enrollment.student_id,
      fee_head_id: feeHeadId ?? null, duration, ...type, mode, value: money(value),
      approved_by_user_id: userId, is_active: true,
    }, { transaction });
    return { row: created, challans: await syncChallans({ studentId: enrollment.student_id, duration, ranges: rangesOf(type) }, transaction) };
  });
  const [out] = (await listConcessions({ campusId, sessionId, enrollmentId })).filter((c) => c.id === row.id);
  return { concession: out, challans };
};

// The type (permanent / temporary) never changes: switch it off and add the other one.
const updateConcession = async ({ campusId, concessionId, data, userId }) => {
  const row = await StudentConcession.findOne({ where: { id: concessionId, campus_id: campusId } });
  if (!row) throw new ApiError(404, 'Concession not found');
  const merged = {
    duration: row.duration,
    kind: data.kind ?? row.kind,
    fromMonth: data.fromMonth !== undefined ? data.fromMonth : ym(row.from_month),
    toMonth: data.toMonth !== undefined ? data.toMonth : ym(row.to_month),
    note: data.note !== undefined ? data.note : row.note,
  };
  const type = checkType(merged);
  const next = {
    ...type,
    fee_head_id: data.feeHeadId !== undefined ? (data.feeHeadId ?? null) : row.fee_head_id,
    mode: data.mode ?? row.mode,
    value: data.value !== undefined ? money(data.value) : money(row.value),
    is_active: data.isActive !== undefined ? Boolean(data.isActive) : row.is_active,
  };
  await checkValues({ campusId, feeHeadId: next.fee_head_id, mode: next.mode, value: next.value });
  if (row.duration === 'temporary' && next.mode !== 'fixed') throw new ApiError(422, 'A temporary concession is an amount in rupees');
  if (row.duration === 'temporary' && next.is_active && ym(next.from_month) <= thisMonth() && ym(next.to_month) >= thisMonth()) {
    await assertRoom({ campusId, sessionId: row.session_id, enrollmentId: row.enrollment_id, concessionId: row.id, value: next.value });
  }
  if (next.is_active) {
    // a permanent SIBLING one switched back on, or made sibling now, needs the check (rows already on keep working)
    if (row.duration === 'permanent' && next.kind === 'sibling' && (!row.is_active || row.kind !== 'sibling')) {
      await assertSiblingVerified(row.student_id, row.session_id);
    }
    await assertNoClash({
      id: row.id, studentId: row.student_id, duration: row.duration, feeHeadId: next.fee_head_id, fromMonth: next.from_month, toMonth: next.to_month,
    });
  }
  const ranges = [...rangesOf(row), ...rangesOf(next)]; // the months before and after the change
  const challans = await sequelize.transaction(async (transaction) => {
    await row.update({ ...next, approved_by_user_id: userId }, { transaction });
    return syncChallans({ studentId: row.student_id, duration: row.duration, ranges }, transaction);
  });
  const [out] = (await listConcessions({ campusId, sessionId: row.session_id, enrollmentId: row.enrollment_id })).filter((c) => c.id === row.id);
  return { concession: out, challans };
};

// generateChallans: the concessions that apply to these students in month / year.
const concessionsForMonth = (studentIds, month, year) => {
  const day = `${year}-${String(month).padStart(2, '0')}-01`;
  return StudentConcession.findAll({
    where: {
      student_id: { [Op.in]: studentIds },
      is_active: true,
      [Op.or]: [
        { duration: 'permanent' },
        { duration: 'temporary', from_month: { [Op.lte]: day }, to_month: { [Op.gte]: day } },
      ],
    },
    order: [['duration', 'ASC'], ['id', 'ASC']],
  });
};

module.exports = {
  listConcessions, createConcession, updateConcession, siblingsForConcession, concessionsForMonth, temporaryRoom,
};
