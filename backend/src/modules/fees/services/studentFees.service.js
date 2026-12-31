const { Op } = require('sequelize');
const {
  sequelize, StudentFeeItem, FeeStructure, FeeHead, FeeChallan, Enrollment, Student, ClassGroup, Section,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money } = require('../utils/feeMath');
const { applyOwnAmountsNow } = require('./applyNow.service');

// Fees → Student fees: a student's own amount for one fee head (e.g. Transport by route).
// Challans generated after saving use it instead of the class / section amount; 0 = not charged;
// no row (null) = the class amount. Challans already generated are not changed, unless the office
// chooses "This month's challan too" (apply 'now', applyNow.service).
// One-time heads (fines, step 55): the amount is charged on the next challan only (charged_challan_id);
// saving the student's amount again = a new fine, charged once more on the next challan.

// { challanId, challanNo } of the challan that charged a one-time amount
const chargedOn = async (rows) => {
  const ids = [...new Set(rows.map((r) => r.charged_challan_id).filter(Boolean))];
  if (!ids.length) return new Map();
  const challans = await FeeChallan.findAll({ where: { id: { [Op.in]: ids } }, attributes: ['id', 'challan_no', 'month', 'year'] });
  return new Map(challans.map((c) => [c.id, { challanId: c.id, challanNo: c.challan_no, month: c.month, year: c.year }]));
};

const headOf = async (campusId, feeHeadId) => {
  const head = await FeeHead.findOne({ where: { id: feeHeadId, campus_id: campusId } });
  if (!head) throw new ApiError(404, 'Fee head not found for this campus');
  return head;
};

// The students of the campus (or a class / section) with the class amount and their own amount.
const listStudentFees = async ({ campusId, sessionId, feeHeadId, classGroupId, sectionId, onlyOwn }) => {
  const head = await headOf(campusId, feeHeadId);
  const where = { campus_id: campusId, session_id: sessionId, status: 'active' };
  if (classGroupId) where.class_group_id = classGroupId;
  if (sectionId) where.section_id = sectionId;
  const [enrollments, structures, own] = await Promise.all([
    Enrollment.findAll({
      where,
      attributes: ['id', 'class_no', 'class_group_id', 'section_id'],
      include: [
        { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
        { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
        { model: Section, as: 'section', attributes: ['id', 'name'] },
      ],
    }),
    FeeStructure.findAll({ where: { campus_id: campusId, session_id: sessionId, fee_head_id: feeHeadId } }),
    StudentFeeItem.findAll({ where: { campus_id: campusId, session_id: sessionId, fee_head_id: feeHeadId } }),
  ]);
  const ownBy = new Map(own.map((o) => [o.enrollment_id, o]));
  const charged = await chargedOn(own);
  const classAmount = (e) => {
    const sec = structures.find((s) => s.class_group_id === e.class_group_id && s.section_id === e.section_id);
    const cls = structures.find((s) => s.class_group_id === e.class_group_id && s.section_id === null);
    const s = sec ?? cls;
    return s ? money(s.amount) : null;
  };
  let students = enrollments.map((e) => {
    const o = ownBy.get(e.id);
    return {
      enrollmentId: e.id,
      classNo: e.class_no,
      classGroupId: e.class_group_id,
      className: e.classGroup?.name ?? null,
      level: e.classGroup?.level ?? null,
      sectionId: e.section_id,
      sectionName: e.section?.name ?? null,
      student: { id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name, grNo: e.student?.gr_no },
      classAmount: classAmount(e),
      ownAmount: o ? money(o.amount) : null,
      note: o?.note ?? '',
      chargedOn: head.frequency === 'once' && o?.charged_challan_id ? charged.get(o.charged_challan_id) ?? null : null,
    };
  });
  if (onlyOwn) students = students.filter((s) => s.ownAmount !== null);
  students.sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || String(a.className).localeCompare(String(b.className))
    || String(a.sectionName).localeCompare(String(b.sectionName)) || (a.classNo ?? 9999) - (b.classNo ?? 9999));
  const chargedAmount = (s) => (s.ownAmount !== null ? s.ownAmount : (s.classAmount ?? 0));
  return {
    feeHead: { id: head.id, name: head.name, frequency: head.frequency, category: head.category },
    students,
    summary: {
      students: students.length,
      own: students.filter((s) => s.ownAmount !== null).length,
      charged: students.filter((s) => chargedAmount(s) > 0).length,
      monthly: money(students.reduce((t, s) => t + chargedAmount(s), 0)),
    },
  };
};

// items: [{ enrollmentId, amount (null = back to the class amount; 0 = not charged), note }]
const saveStudentFees = async ({ campusId, sessionId, feeHeadId, items, userId, apply = 'next' }) => {
  await headOf(campusId, feeHeadId);
  if (!items?.length) throw new ApiError(422, 'Nothing to save');
  const ids = [...new Set(items.map((i) => i.enrollmentId))];
  const valid = await Enrollment.findAll({ where: { id: { [Op.in]: ids }, campus_id: campusId, session_id: sessionId }, attributes: ['id'] });
  if (valid.length !== ids.length) throw new ApiError(422, 'A student is not enrolled at this campus in this session');
  let saved = 0;
  let cleared = 0;
  let now = null;
  await sequelize.transaction(async (transaction) => {
    for (const i of items) {
      const where = { enrollment_id: i.enrollmentId, fee_head_id: feeHeadId };
      const row = await StudentFeeItem.findOne({ where, transaction });
      if (i.amount === null || i.amount === undefined || i.amount === '') {
        if (row) { await row.destroy({ transaction }); cleared += 1; }
        continue;
      }
      const amount = money(Number(i.amount));
      if (!(amount >= 0)) throw new ApiError(422, 'An amount cannot be negative');
      // saved again = a new amount: a one-time one is charged once more on the next challan
      const values = { amount, note: i.note?.trim() || null, updated_by: userId, charged_challan_id: null };
      if (row) await row.update(values, { transaction });
      else await StudentFeeItem.create({ ...where, ...values, campus_id: campusId, session_id: sessionId }, { transaction });
      saved += 1;
    }
    // apply 'now': also on this month's challan already made (applyNow.service)
    if (apply === 'now') {
      now = await applyOwnAmountsNow({ campusId, sessionId, entries: items.map((i) => ({ enrollmentId: i.enrollmentId, feeHeadId })) }, transaction);
    }
  });
  return { saved, cleared, now };
};

// Per fee head: how many students have their own amount (and how many of them are charged).
// Used by Generate challans to tick those heads.
const studentFeeSummary = async ({ campusId, sessionId }) => {
  const rows = await StudentFeeItem.findAll({
    where: { campus_id: campusId, session_id: sessionId },
    attributes: ['fee_head_id', 'amount', 'charged_challan_id'],
    include: [
      { model: Enrollment, as: 'enrollment', attributes: [], where: { status: 'active' } },
      { model: FeeHead, as: 'feeHead', attributes: ['frequency'] },
    ],
    raw: true,
  });
  const by = new Map();
  for (const r of rows) {
    const x = by.get(r.fee_head_id) ?? { feeHeadId: r.fee_head_id, students: 0, charged: 0 };
    x.students += 1;
    // a one-time amount already charged is not waiting any more
    if (money(r.amount) > 0 && !(r['feeHead.frequency'] === 'once' && r.charged_challan_id)) x.charged += 1;
    by.set(r.fee_head_id, x);
  }
  return { heads: [...by.values()] };
};

// One student (Collect fee → the student's account): every active fee head of the campus with the
// class (or section) amount and the student's own amount.
const enrollmentOf = async (campusId, sessionId, enrollmentId) => {
  const e = await Enrollment.findOne({ where: { id: enrollmentId, campus_id: campusId, session_id: sessionId }, attributes: ['id', 'class_group_id', 'section_id'] });
  if (!e) throw new ApiError(404, 'Student not found at this campus in this session');
  return e;
};

const studentFeesOf = async ({ campusId, sessionId, enrollmentId }) => {
  const e = await enrollmentOf(campusId, sessionId, enrollmentId);
  const [heads, structures, own] = await Promise.all([
    FeeHead.findAll({ where: { campus_id: campusId, is_active: true }, order: [['category', 'ASC'], ['name', 'ASC']] }),
    FeeStructure.findAll({ where: { campus_id: campusId, session_id: sessionId, class_group_id: e.class_group_id } }),
    StudentFeeItem.findAll({ where: { enrollment_id: e.id } }),
  ]);
  const ownBy = new Map(own.map((o) => [o.fee_head_id, o]));
  const charged = await chargedOn(own);
  return {
    enrollmentId: e.id,
    heads: heads.map((h) => {
      const sec = structures.find((x) => x.fee_head_id === h.id && x.section_id === e.section_id && e.section_id !== null);
      const cls = structures.find((x) => x.fee_head_id === h.id && x.section_id === null);
      const st = sec ?? cls;
      const o = ownBy.get(h.id);
      return {
        feeHeadId: h.id, name: h.name, category: h.category, frequency: h.frequency,
        classAmount: st ? money(st.amount) : null,
        ownAmount: o ? money(o.amount) : null,
        note: o?.note ?? '',
        chargedOn: h.frequency === 'once' && o?.charged_challan_id ? charged.get(o.charged_challan_id) ?? null : null,
      };
    }),
  };
};

// items: [{ feeHeadId, amount (null = back to the class amount; 0 = not charged), note }]
const saveStudentFeesOf = async ({ campusId, sessionId, enrollmentId, items, userId, apply = 'next' }) => {
  const e = await enrollmentOf(campusId, sessionId, enrollmentId);
  if (!items?.length) throw new ApiError(422, 'Nothing to save');
  const headIds = [...new Set(items.map((i) => i.feeHeadId))];
  const valid = await FeeHead.count({ where: { id: { [Op.in]: headIds }, campus_id: campusId } });
  if (valid !== headIds.length) throw new ApiError(422, 'A fee head does not belong to this campus');
  let saved = 0;
  let cleared = 0;
  let now = null;
  await sequelize.transaction(async (transaction) => {
    for (const i of items) {
      const where = { enrollment_id: e.id, fee_head_id: i.feeHeadId };
      const row = await StudentFeeItem.findOne({ where, transaction });
      if (i.amount === null || i.amount === undefined || i.amount === '') {
        if (row) { await row.destroy({ transaction }); cleared += 1; }
        continue;
      }
      const amount = money(Number(i.amount));
      if (!(amount >= 0)) throw new ApiError(422, 'An amount cannot be negative');
      // saved again = a new amount: a one-time one is charged once more on the next challan
      const values = { amount, note: i.note?.trim() || null, updated_by: userId, charged_challan_id: null };
      if (row) await row.update(values, { transaction });
      else await StudentFeeItem.create({ ...where, ...values, campus_id: campusId, session_id: sessionId }, { transaction });
      saved += 1;
    }
    if (apply === 'now') {
      now = await applyOwnAmountsNow({ campusId, sessionId, entries: items.map((i) => ({ enrollmentId: e.id, feeHeadId: i.feeHeadId })) }, transaction);
    }
  });
  return { saved, cleared, now, ...(await studentFeesOf({ campusId, sessionId, enrollmentId })) };
};

module.exports = { listStudentFees, saveStudentFees, studentFeeSummary, studentFeesOf, saveStudentFeesOf };
