const { Op } = require('sequelize');
const {
  sequelize, FeeChallan, Enrollment, Student, StudentContact, GuardianStudent, ClassGroup, Section,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, OPEN, getFeeSettings, fineDueOn, localToday } = require('../utils/feeMath');
const { recordPayment } = require('./feePayments.service');
const { listChallans } = require('./feeChallans.service');

// Siblings (kin) and family challans.
// Siblings = children of the same GUARDIAN: linked to the same guardian (guardians table), or
// sharing a parent / guardian phone number, or the same father CNIC. The office can also decide by
// hand (students.fee_family_code): the same code = one family whatever the data says; '-' = this
// child is never put in a family. On a family challan the month's challans of the siblings share a
// family number (FM-000123): printed together with a family total, and a family payment pays
// every child's challan.

const digits = (v) => String(v ?? '').replace(/\D/g, '');

// Keys a student can be matched on.
const familyKeysOf = (student) => {
  const code = student.fee_family_code ?? null;
  if (code === '-') return [];
  if (code) return [`M:${code}`];
  const keys = [];
  for (const g of student.guardianLinks ?? []) keys.push(`G:${g.guardian_id}`);
  const cnic = digits(student.father_cnic);
  if (cnic.length >= 13) keys.push(`C:${cnic}`);
  for (const c of student.contacts ?? []) {
    const p = digits(c.phone).slice(-10);
    if (p.length >= 10) keys.push(`P:${p}`);
  }
  return [...new Set(keys)];
};

const STUDENT_FAMILY_INCLUDE = {
  model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'father_cnic', 'gr_no', 'gender', 'fee_family_code'],
  include: [{ model: StudentContact, as: 'contacts', attributes: ['id', 'phone'] }],
};

// Attach guardian links (student -> [{ guardian_id }]) to the loaded students.
const withGuardianLinks = async (students) => {
  const ids = students.map((s) => s.id);
  const links = ids.length ? await GuardianStudent.findAll({ where: { student_id: ids }, attributes: ['student_id', 'guardian_id'], raw: true }) : [];
  for (const s of students) s.guardianLinks = links.filter((l) => l.student_id === s.id);
  return students;
};

// Union-find over the keys, so A~B (same phone) and B~C (same CNIC) end up in one family.
const groupStudents = (students) => {
  const parent = new Map(students.map((s) => [s.id, s.id]));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const byKey = new Map();
  for (const s of students) {
    for (const k of familyKeysOf(s)) {
      if (byKey.has(k)) parent.set(find(s.id), find(byKey.get(k)));
      else byKey.set(k, s.id);
    }
  }
  const groups = new Map();
  for (const s of students) {
    const root = find(s.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(s.id);
  }
  return [...groups.values()].filter((g) => g.length > 1);
};

// Puts the siblings of one month on family challans (mode 'family') or back on separate ones
// ('separate'). Only open challans (unpaid / part paid) of that month; a paid one keeps its state.
const setFamilyChallans = async ({ campusId, sessionId, month, year, mode }) => {
  const challans = await FeeChallan.findAll({
    where: { campus_id: campusId, session_id: sessionId, month, year, status: { [Op.in]: OPEN } },
    include: [{
      model: Enrollment, as: 'enrollment', required: true, attributes: ['id', 'student_id'],
      include: [STUDENT_FAMILY_INCLUDE],
    }],
  });
  await withGuardianLinks([...new Map(challans.map((c) => [c.enrollment.student.id, c.enrollment.student])).values()]);
  if (mode === 'separate') {
    const ids = challans.filter((c) => c.family_no).map((c) => c.id);
    if (ids.length) await FeeChallan.update({ family_no: null }, { where: { id: ids } });
    return { families: 0, challans: 0, separated: ids.length };
  }
  const byStudent = new Map();
  for (const c of challans) {
    const st = c.enrollment.student;
    if (!byStudent.has(st.id)) byStudent.set(st.id, { student: st, challans: [] });
    byStudent.get(st.id).challans.push(c);
  }
  const groups = groupStudents([...byStudent.values()].map((v) => v.student));
  let inFamilies = 0;
  await sequelize.transaction(async (transaction) => {
    for (const g of groups) {
      const members = g.flatMap((sid) => byStudent.get(sid).challans);
      const familyNo = `FM-${String(Math.min(...members.map((c) => c.id))).padStart(6, '0')}`;
      await FeeChallan.update({ family_no: familyNo }, { where: { id: members.map((c) => c.id) }, transaction });
      inFamilies += members.length;
    }
    // challans of children with no sibling this month are separate
    const grouped = new Set(groups.flat());
    const alone = [...byStudent.values()].filter((v) => !grouped.has(v.student.id)).flatMap((v) => v.challans).filter((c) => c.family_no).map((c) => c.id);
    if (alone.length) await FeeChallan.update({ family_no: null }, { where: { id: alone }, transaction });
  });
  return { families: groups.length, challans: inFamilies };
};

// The challans of one family (any status but cancelled), with the family's balance.
const familyAccount = async ({ campusId, sessionId, familyNo }) => {
  if (!sessionId) throw new ApiError(422, 'sessionId is required');
  const { data } = await listChallans({ campusId, sessionId, familyNo, limit: 50 });
  const live = data.filter((c) => c.status !== 'cancelled');
  if (!live.length) throw new ApiError(404, 'Family challan not found');
  return {
    familyNo,
    challans: live,
    total: money(live.reduce((s, c) => s + c.total, 0)),
    paid: money(live.reduce((s, c) => s + c.paid, 0)),
    balance: money(live.reduce((s, c) => s + c.balance + (c.pendingFine ?? 0), 0)),
  };
};

// One payment for the whole family: shared over the children's open challans, the earliest due
// first, each up to what it owes (its late fine included). A receipt per child.
const payFamily = async ({ campusId, sessionId, familyNo, amount, paymentDate, method, referenceNo, receivedBy, notes, accountId }) => {
  if (!sessionId) throw new ApiError(422, 'sessionId is required');
  const settings = await getFeeSettings(campusId);
  const today = localToday();
  const open = await FeeChallan.findAll({
    where: { campus_id: campusId, session_id: sessionId, family_no: familyNo, status: { [Op.in]: OPEN } },
    include: [{ association: 'items' }],
    order: [['due_date', 'ASC'], ['id', 'ASC']],
  });
  if (!open.length) throw new ApiError(409, 'Nothing is owed on this family challan');
  const owedOf = (c) => money(money(c.total_amount) - money(c.paid_amount) + fineDueOn(c, c.items, settings, today));
  const owed = money(open.reduce((s, c) => s + owedOf(c), 0));
  let left = money(amount);
  if (left <= 0) throw new ApiError(422, 'Enter an amount');
  if (left > owed) throw new ApiError(422, `The amount is more than the family owes (Rs ${owed})`);
  const receipts = [];
  for (const c of open) {
    if (left <= 0) break;
    const pay = Math.min(left, owedOf(c));
    if (pay <= 0) continue;
    const r = await recordPayment({ challanId: c.id, campusId, amount: pay, paymentDate, method, referenceNo, receivedBy, notes: notes || `Family ${familyNo}`, accountId });
    receipts.push({ challanId: c.id, challanNo: c.challan_no, paymentId: r.paymentId, amount: pay, receiptNo: r.challan?.payments?.find((p) => p.id === r.paymentId)?.receiptNo ?? null });
    left = money(left - pay);
  }
  return { receipts, account: await familyAccount({ campusId, sessionId, familyNo }) };
};

// The brothers / sisters of one student (active this session, same campus), as matched now.
const siblingsOf = async ({ campusId, sessionId, enrollmentId }) => {
  if (!sessionId) throw new ApiError(422, 'sessionId is required');
  const enrollments = await Enrollment.findAll({
    where: { campus_id: campusId, session_id: sessionId, status: 'active' },
    attributes: ['id', 'student_id', 'class_group_id', 'section_id'],
    include: [STUDENT_FAMILY_INCLUDE, { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] }, { model: Section, as: 'section', attributes: ['id', 'name'] }],
  });
  const me = enrollments.find((e) => e.id === enrollmentId);
  if (!me) throw new ApiError(404, 'Student not found in this session');
  await withGuardianLinks(enrollments.map((e) => e.student));
  const group = groupStudents(enrollments.map((e) => e.student)).find((g) => g.includes(me.student.id)) ?? [me.student.id];
  return {
    familyCode: me.student.fee_family_code ?? null,
    siblings: enrollments.filter((e) => group.includes(e.student.id) && e.id !== me.id).map((e) => ({
      enrollmentId: e.id, studentId: e.student.id, fullName: e.student.full_name, grNo: e.student.gr_no,
      className: e.classGroup?.name, sectionName: e.section?.name, familyCode: e.student.fee_family_code ?? null,
    })),
  };
};

// The office decides by hand: join `studentId` to `withStudentId`'s family, or 'separate' (never
// in a family), or 'auto' (back to automatic matching).
const setFamilyCode = async ({ studentId, mode, withStudentId }) => {
  const student = await Student.findByPk(studentId);
  if (!student) throw new ApiError(404, 'Student not found');
  if (mode === 'auto') { await student.update({ fee_family_code: null }); return { familyCode: null }; }
  if (mode === 'separate') { await student.update({ fee_family_code: '-' }); return { familyCode: '-' }; }
  const other = await Student.findByPk(withStudentId);
  if (!other || other.id === student.id) throw new ApiError(422, 'Choose another student to join');
  const code = other.fee_family_code && other.fee_family_code !== '-' ? other.fee_family_code : `F${other.id}`;
  await sequelize.transaction(async (transaction) => {
    if (other.fee_family_code !== code) await other.update({ fee_family_code: code }, { transaction });
    await student.update({ fee_family_code: code }, { transaction });
  });
  return { familyCode: code };
};

module.exports = { familyKeysOf, groupStudents, setFamilyChallans, familyAccount, payFamily, siblingsOf, setFamilyCode };
