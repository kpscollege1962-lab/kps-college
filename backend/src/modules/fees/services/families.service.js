const { Op } = require('sequelize');
const {
  sequelize, FeeChallan, Enrollment, Student, StudentContact, GuardianStudent, ClassGroup, Section, Campus,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const { money, OPEN, getFeeSettings, fineDueOn, localToday } = require('../utils/feeMath');
const { listChallans, getChallanDetail } = require('./feeChallans.service');
const { normName, isDummyCnic } = require('../utils/siblingCheck');

// Siblings (kin) and family challans.
// Siblings = children of the same GUARDIAN: linked to the same guardian (guardians table), or
// sharing a parent / guardian phone number, or the same father CNIC. The office can also decide by
// hand (students.fee_family_code): the same code = one family whatever the data says; '-' = this
// child is never put in a family. On a family challan the month's challans of the siblings share a
// family number (FM-000123): printed together with a family total, and a family payment pays
// every child's challan.
// Families cross the campuses (a brother at the Male campus, a sister at the Female campus): the
// match looks at every campus, one family number covers both campuses' challans, and either
// counter receives the family payment (each child's share goes into that child's own campus
// accounts).

const digits = (v) => String(v ?? '').replace(/\D/g, '');

// Keys a student can be matched on. Two bases (user, Dec 2026: "by guardian and by father"):
//   father   = the same father CNIC (13 digits, not a dummy) AND the same father name
//   guardian = a linked guardian account or the same guardian phone (student contacts)
// A family set by hand (fee_family_code) wins over both; '-' = never in a family.
const BASES = ['father', 'guardian'];
const familyKeysOf = (student, basis = 'father') => {
  const code = student.fee_family_code ?? null;
  if (code === '-') return [];
  if (code) return [`M:${code}`];
  const keys = [];
  if (basis === 'father') {
    const cnic = digits(student.father_cnic);
    const name = normName(student.father_name);
    if (cnic.length === 13 && !isDummyCnic(cnic) && name) keys.push(`F:${cnic}:${name}`);
  } else {
    for (const g of student.guardianLinks ?? []) keys.push(`G:${g.guardian_id}`);
    for (const c of student.contacts ?? []) {
      const p = digits(c.phone).slice(-10);
      if (p.length >= 10) keys.push(`P:${p}`);
    }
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
const groupStudents = (students, basis = 'father') => {
  const parent = new Map(students.map((s) => [s.id, s.id]));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const byKey = new Map();
  for (const s of students) {
    for (const k of familyKeysOf(s, basis)) {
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
// The match runs over every campus (a family can have children at both); 'separate' only takes
// THIS campus's challans out (a family left with one child is ended). A family keeps the number it
// already has, so challans printed before still match.
const setFamilyChallans = async ({ campusId, sessionId, month, year, mode, basis = 'father' }) => {
  const challans = await FeeChallan.findAll({
    where: { session_id: sessionId, month, year, status: { [Op.in]: OPEN } },
    include: [{
      model: Enrollment, as: 'enrollment', required: true, attributes: ['id', 'student_id'],
      include: [STUDENT_FAMILY_INCLUDE],
    }],
  });
  await withGuardianLinks([...new Map(challans.map((c) => [c.enrollment.student.id, c.enrollment.student])).values()]);
  const mine = (c) => c.campus_id === campusId;

  if (mode === 'separate') {
    const ids = challans.filter((c) => mine(c) && c.family_no).map((c) => c.id);
    let ended = [];
    await sequelize.transaction(async (transaction) => {
      if (ids.length) await FeeChallan.update({ family_no: null }, { where: { id: ids }, transaction });
      // families of the other campus left with a single child are ended too
      const left = new Map();
      for (const c of challans) if (c.family_no && !ids.includes(c.id)) left.set(c.family_no, [...(left.get(c.family_no) ?? []), c.id]);
      ended = [...left.values()].filter((x) => x.length === 1).flat();
      if (ended.length) await FeeChallan.update({ family_no: null }, { where: { id: ended }, transaction });
    });
    return { families: 0, challans: 0, separated: ids.length };
  }

  const byStudent = new Map();
  for (const c of challans) {
    const st = c.enrollment.student;
    if (!byStudent.has(st.id)) byStudent.set(st.id, { student: st, challans: [] });
    byStudent.get(st.id).challans.push(c);
  }
  // only families with a child of this campus are touched
  const groups = groupStudents([...byStudent.values()].map((v) => v.student), basis)
    .filter((g) => g.some((sid) => byStudent.get(sid).challans.some(mine)));
  let inFamilies = 0;
  await sequelize.transaction(async (transaction) => {
    for (const g of groups) {
      const members = g.flatMap((sid) => byStudent.get(sid).challans);
      const kept = members.map((c) => c.family_no).filter(Boolean).sort();
      const familyNo = kept[0] ?? `FM-${String(Math.min(...members.map((c) => c.id))).padStart(6, '0')}`;
      await FeeChallan.update({ family_no: familyNo }, { where: { id: members.map((c) => c.id) }, transaction });
      inFamilies += members.filter(mine).length;
    }
    // this campus's challans of children with no sibling this month are separate
    const grouped = new Set(groups.flat());
    const alone = [...byStudent.values()].filter((v) => !grouped.has(v.student.id)).flatMap((v) => v.challans)
      .filter((c) => mine(c) && c.family_no).map((c) => c.id);
    if (alone.length) await FeeChallan.update({ family_no: null }, { where: { id: alone }, transaction });
  });
  return { families: groups.length, challans: inFamilies };
};

const campusNames = async (ids) => {
  const rows = ids.length ? await Campus.findAll({ where: { id: ids }, attributes: ['id', 'name'], raw: true }) : [];
  return new Map(rows.map((c) => [c.id, c.name]));
};

// The challans of one family (any status but cancelled), on every campus, with the family's
// balance. The family must have a challan at `campusId` (the counter asking). Each challan carries
// its campus; this campus's children come first.
// group (step 67): only that challan group ('main' = the main fee challans); none = every challan.
const groupWhere = (group) => (group ? { challan_group: group === 'main' ? '' : group } : {});
const familyAccount = async ({ campusId, sessionId, familyNo, group }) => {
  if (!sessionId) throw new ApiError(422, 'sessionId is required');
  const campusIds = (await FeeChallan.findAll({
    where: { session_id: sessionId, family_no: familyNo }, attributes: ['campus_id'], group: ['campus_id'], raw: true,
  })).map((r) => r.campus_id);
  if (!campusIds.includes(campusId)) throw new ApiError(404, 'Family challan not found');
  const names = await campusNames(campusIds);
  const lists = await Promise.all(campusIds.map((id) => listChallans({ campusId: id, sessionId, familyNo, group, limit: 50 })));
  const live = lists.flatMap((l, n) => l.data.map((c) => ({ ...c, campusId: campusIds[n], campusName: names.get(campusIds[n]) ?? null })))
    .filter((c) => c.status !== 'cancelled')
    .sort((a, b) => Number(b.campusId === campusId) - Number(a.campusId === campusId));
  if (!live.length) throw new ApiError(404, 'Family challan not found');
  return {
    familyNo,
    group: group ?? null,
    campusId,
    challans: live,
    otherCampuses: campusIds.filter((id) => id !== campusId).map((id) => ({ id, name: names.get(id) ?? null })),
    total: money(live.reduce((s, c) => s + c.total, 0)),
    paid: money(live.reduce((s, c) => s + c.paid, 0)),
    balance: money(live.reduce((s, c) => s + c.balance + (c.pendingFine ?? 0), 0)),
  };
};

// One payment for the whole family, received at `campusId`'s counter: shared over the children's
// open challans on every campus, the earliest due first, each up to what it owes (its late fine
// included). A receipt per child. A child of another campus is paid into THAT campus's accounts
// (its default cash / bank account); the chosen account is used for this campus's children.
// One family payment = a payment per child's challan, ALL saved or NONE (one transaction).
const payFamily = async ({ campusId, sessionId, familyNo, group, amount, paymentDate, method, referenceNo, receivedBy, notes, accountId, actor = null }) => {
  if (!sessionId) throw new ApiError(422, 'sessionId is required');
  const here = await FeeChallan.count({ where: { campus_id: campusId, session_id: sessionId, family_no: familyNo } });
  if (!here) throw new ApiError(404, 'Family challan not found');
  const { paymentInside } = require('./feePayments.service');
  const today = localToday();
  const receipts = await sequelize.transaction(async (transaction) => {
    const open = await FeeChallan.findAll({
      where: { session_id: sessionId, family_no: familyNo, status: { [Op.in]: OPEN }, ...groupWhere(group) },
      include: [{ association: 'items' }],
      order: [['due_date', 'ASC'], ['id', 'ASC']],
      transaction,
    });
    if (!open.length) throw new ApiError(409, 'Nothing is owed on this family challan');
    const settingsOf = new Map();
    for (const id of new Set(open.map((c) => c.campus_id))) settingsOf.set(id, await getFeeSettings(id, transaction));
    const names = await campusNames([...new Set([campusId, ...open.map((c) => c.campus_id)])]);
    const owedOf = (c) => money(money(c.total_amount) - money(c.paid_amount) + fineDueOn(c, c.items, settingsOf.get(c.campus_id), today));
    const owed = money(open.reduce((s, c) => s + owedOf(c), 0));
    let left = money(amount);
    if (left <= 0) throw new ApiError(422, 'Enter an amount');
    if (left > owed) throw new ApiError(422, `The amount is more than the family owes (Rs ${owed})`);
    const out = [];
    for (const c of open) {
      if (left <= 0) break;
      const pay = Math.min(left, owedOf(c));
      if (pay <= 0) continue;
      // another campus's child: into THAT campus's account (the bank printed on its challan, else its default)
      const other = c.campus_id !== campusId;
      const note = notes || `Family ${familyNo}${other ? `, received at ${names.get(campusId) ?? 'the other campus'}` : ''}`;
      const paymentId = await paymentInside({
        challanId: c.id, campusId: c.campus_id, amount: pay, paymentDate, method, referenceNo, receivedBy,
        notes: note, accountId: other ? undefined : accountId, actor,
      }, transaction);
      out.push({ challanId: c.id, challanNo: c.challan_no, paymentId, amount: pay, campusId: c.campus_id, campusName: names.get(c.campus_id) ?? null });
      left = money(left - pay);
    }
    return out;
  });
  tell('feePaid', receipts.map((r) => r.paymentId));
  for (const r of receipts) {
    const detail = await getChallanDetail(r.challanId, r.campusId);
    r.receiptNo = detail.challan?.payments?.find((p) => p.id === r.paymentId)?.receiptNo ?? null;
  }
  return { receipts, account: await familyAccount({ campusId, sessionId, familyNo, group }) };
};

// The brothers / sisters of one student (active this session, on ANY campus), as matched now.
const siblingsOf = async ({ campusId, sessionId, enrollmentId, basis = 'father' }) => {
  if (!sessionId) throw new ApiError(422, 'sessionId is required');
  const enrollments = await Enrollment.findAll({
    where: { session_id: sessionId, status: 'active' },
    attributes: ['id', 'student_id', 'campus_id', 'class_group_id', 'section_id'],
    include: [STUDENT_FAMILY_INCLUDE, { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] }, { model: Section, as: 'section', attributes: ['id', 'name'] }],
  });
  const me = enrollments.find((e) => e.id === enrollmentId && e.campus_id === campusId);
  if (!me) throw new ApiError(404, 'Student not found in this session');
  await withGuardianLinks(enrollments.map((e) => e.student));
  const group = groupStudents(enrollments.map((e) => e.student), basis).find((g) => g.includes(me.student.id)) ?? [me.student.id];
  const found = enrollments.filter((e) => group.includes(e.student.id) && e.id !== me.id);
  const names = await campusNames([...new Set(found.map((e) => e.campus_id))]);
  return {
    basis,
    me: { enrollmentId: me.id, studentId: me.student.id },
    fatherName: me.student.father_name ?? null,
    fatherCnic: me.student.father_cnic ?? null,
    familyCode: me.student.fee_family_code ?? null,
    siblings: found.map((e) => ({
      enrollmentId: e.id, studentId: e.student.id, fullName: e.student.full_name, grNo: e.student.gr_no,
      className: e.classGroup?.name, sectionName: e.section?.name, familyCode: e.student.fee_family_code ?? null,
      campusId: e.campus_id, campusName: names.get(e.campus_id) ?? null, otherCampus: e.campus_id !== campusId,
    })).sort((a, b) => Number(a.otherCampus) - Number(b.otherCampus)),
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

// Collect fee → "Make family challan": the unpaid challans of this student and of the brothers /
// sisters matched on `basis` (any campus) get one family number, so they are paid together. An
// existing family number among them is kept. Needs at least one brother / sister with an unpaid
// challan (409).
const makeFamilyChallan = async ({ campusId, sessionId, enrollmentId, basis = 'father' }) => {
  const sib = await siblingsOf({ campusId, sessionId, enrollmentId, basis });
  const enrollmentIds = [enrollmentId, ...sib.siblings.map((s) => s.enrollmentId)];
  const challans = await FeeChallan.findAll({ where: { enrollment_id: enrollmentIds, session_id: sessionId, status: { [Op.in]: OPEN } } });
  const mine = challans.filter((c) => c.enrollment_id === enrollmentId);
  if (!mine.length) throw new ApiError(409, 'This student has no unpaid challan to put on a family challan');
  const children = new Set(challans.map((c) => c.enrollment_id));
  if (children.size < 2) {
    throw new ApiError(409, sib.siblings.length
      ? 'The brothers / sisters have no unpaid challan: generate their challans first'
      : `No brother / sister found ${basis === 'father' ? 'with the same father CNIC and father name' : 'with the same guardian (account or phone)'}`);
  }
  const kept = challans.map((c) => c.family_no).filter(Boolean).sort();
  const familyNo = kept[0] ?? `FM-${String(Math.min(...challans.map((c) => c.id))).padStart(6, '0')}`;
  await FeeChallan.update({ family_no: familyNo }, { where: { id: challans.map((c) => c.id) } });
  return { familyNo, children: children.size, challans: challans.length, basis };
};

// Take this student's unpaid challans off their family challan; a family left with one child ends.
const leaveFamilyChallan = async ({ campusId, sessionId, enrollmentId }) => {
  const mine = await FeeChallan.findAll({ where: { enrollment_id: enrollmentId, campus_id: campusId, session_id: sessionId, status: { [Op.in]: OPEN }, family_no: { [Op.ne]: null } } });
  if (!mine.length) throw new ApiError(409, 'This student is not on a family challan');
  const numbers = [...new Set(mine.map((c) => c.family_no))];
  await sequelize.transaction(async (transaction) => {
    await FeeChallan.update({ family_no: null }, { where: { id: mine.map((c) => c.id) }, transaction });
    for (const no of numbers) {
      const left = await FeeChallan.findAll({ where: { family_no: no, status: { [Op.in]: OPEN } }, attributes: ['id', 'enrollment_id'], transaction });
      if (new Set(left.map((c) => c.enrollment_id)).size < 2) {
        await FeeChallan.update({ family_no: null }, { where: { id: left.map((c) => c.id) }, transaction });
      }
    }
  });
  return { separated: mine.length };
};

module.exports = {
  BASES, familyKeysOf, groupStudents, setFamilyChallans, familyAccount, payFamily, siblingsOf, setFamilyCode, makeFamilyChallan, leaveFamilyChallan,
};
