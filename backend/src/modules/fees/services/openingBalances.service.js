const { sequelize, FeeOpeningBalance, Enrollment, Student, ClassGroup, Section, FeeChallan } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, periodLabel } = require('../utils/feeMath');
const { applyOpeningNow } = require('./applyNow.service');

// Fee setup → Opening balance: each student's old unpaid fee from before the software (baqaya).
// It is added to the student's next generated challan as an arrears line "Previous dues"; after
// that it is locked (shown with the challan it went into) until that challan is cancelled.

const listOpeningBalances = async ({ campusId, sessionId, classGroupId }) => {
  const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: campusId, session_id: sessionId } });
  if (!cls) throw new ApiError(404, 'Class not found in this session');
  const enrollments = await Enrollment.findAll({
    where: { campus_id: campusId, session_id: sessionId, class_group_id: classGroupId, status: 'active' },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
    order: [[{ model: Section, as: 'section' }, 'name', 'ASC'], ['class_no', 'ASC']],
  });
  const rows = enrollments.length ? await FeeOpeningBalance.findAll({
    where: { session_id: sessionId, enrollment_id: enrollments.map((e) => e.id) },
    include: [{ model: FeeChallan, as: 'carriedChallan', attributes: ['id', 'challan_no', 'month', 'year', 'status'] }],
  }) : [];
  const byEnrollment = new Map(rows.map((r) => [r.enrollment_id, r]));
  const students = enrollments.map((e) => {
    const r = byEnrollment.get(e.id);
    const ch = r?.carriedChallan && r.carriedChallan.status !== 'cancelled' ? r.carriedChallan : null;
    return {
      enrollmentId: e.id,
      classNo: e.class_no,
      sectionName: e.section?.name ?? null,
      student: { id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name, grNo: e.student?.gr_no },
      amount: r ? money(r.amount) : 0,
      note: r?.note ?? '',
      addedTo: ch ? { challanNo: ch.challan_no, period: periodLabel(ch.month, ch.year) } : null,
    };
  });
  return {
    classInfo: { id: cls.id, name: cls.name },
    students,
    total: money(students.reduce((s, x) => s + x.amount, 0)),
  };
};

// rows: [{ enrollmentId, amount, note }]; 0 / empty = no old dues. Rows already added to a
// challan are left as they are.
const saveOpeningBalances = async ({ campusId, sessionId, classGroupId, rows, userId, apply = 'next' }) => {
  const enrollments = await Enrollment.findAll({
    where: { campus_id: campusId, session_id: sessionId, class_group_id: classGroupId, status: 'active' }, attributes: ['id'],
  });
  const valid = new Set(enrollments.map((e) => e.id));
  let saved = 0;
  let locked = 0;
  let now = null;
  await sequelize.transaction(async (transaction) => {
    for (const r of rows) {
      if (!valid.has(r.enrollmentId)) throw new ApiError(422, 'A student is not in this class');
      const amount = money(Number(r.amount) || 0);
      if (amount < 0) throw new ApiError(422, 'An old balance cannot be negative');
      const row = await FeeOpeningBalance.findOne({ where: { session_id: sessionId, enrollment_id: r.enrollmentId }, transaction });
      if (row?.carried_challan_id) {
        const ch = await FeeChallan.findByPk(row.carried_challan_id, { transaction });
        if (ch && ch.status !== 'cancelled') {
          if (money(row.amount) !== amount) locked += 1;
          continue;
        }
      }
      if (!(amount > 0)) { if (row) await row.destroy({ transaction }); continue; }
      const values = { amount, note: r.note?.trim() || null, carried_challan_id: null, updated_by: userId };
      if (row) await row.update(values, { transaction });
      else await FeeOpeningBalance.create({ ...values, campus_id: campusId, session_id: sessionId, enrollment_id: r.enrollmentId }, { transaction });
      saved += 1;
    }
    // apply 'now': on this month's main fee challan already made (applyNow.service)
    if (apply === 'now') {
      now = await applyOpeningNow({ sessionId, enrollmentIds: rows.map((r) => r.enrollmentId) }, transaction);
    }
  });
  return { saved, locked, now };
};

module.exports = { listOpeningBalances, saveOpeningBalances };
