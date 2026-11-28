const { Op } = require('sequelize');
const {
  StudentConcession, Enrollment, Student, ClassGroup, Section, FeeHead, User,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money } = require('../utils/feeMath');

// Concessions apply to challans generated AFTER they are saved; existing challans are not changed.

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || null : null);

const dto = (c) => ({
  id: c.id,
  enrollmentId: c.enrollment_id,
  feeHeadId: c.fee_head_id,
  feeHeadName: c.feeHead?.name ?? null,
  kind: c.kind,
  mode: c.mode,
  value: money(c.value),
  note: c.note,
  isActive: Boolean(c.is_active),
  approvedByName: userName(c.approvedBy),
  createdAt: c.createdAt,
  student: c.enrollment?.student ? {
    id: c.enrollment.student.id, fullName: c.enrollment.student.full_name, grNo: c.enrollment.student.gr_no,
  } : undefined,
  class: c.enrollment ? {
    className: c.enrollment.classGroup?.name ?? null, sectionName: c.enrollment.section?.name ?? null, classNo: c.enrollment.class_no,
  } : undefined,
});

const includes = [
  {
    model: Enrollment, as: 'enrollment',
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
  },
  { model: FeeHead, as: 'feeHead', attributes: ['id', 'name'] },
  { model: User, as: 'approvedBy', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

const listConcessions = async ({ campusId, sessionId, enrollmentId, activeOnly }) => {
  const where = { campus_id: campusId, session_id: sessionId };
  if (enrollmentId) where.enrollment_id = enrollmentId;
  if (activeOnly) where.is_active = true;
  const rows = await StudentConcession.findAll({
    where, include: includes,
    order: [['is_active', 'DESC'], [{ model: Enrollment, as: 'enrollment' }, { model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], ['id', 'ASC']],
  });
  return rows.map(dto);
};

const checkValues = async ({ campusId, feeHeadId, mode, value }) => {
  if (mode === 'percent' && (money(value) <= 0 || money(value) > 100)) throw new ApiError(422, 'A percentage must be between 1 and 100');
  if (mode === 'fixed' && money(value) <= 0) throw new ApiError(422, 'Enter the amount off');
  if (feeHeadId) {
    const head = await FeeHead.findOne({ where: { id: feeHeadId, campus_id: campusId } });
    if (!head) throw new ApiError(422, 'That fee head does not belong to this campus');
  }
};

const createConcession = async ({ campusId, sessionId, enrollmentId, feeHeadId, kind, mode, value, note, userId }) => {
  const enrollment = await Enrollment.findOne({ where: { id: enrollmentId, campus_id: campusId, session_id: sessionId } });
  if (!enrollment) throw new ApiError(422, 'That student is not enrolled at this campus in this session');
  await checkValues({ campusId, feeHeadId, mode, value });
  const same = await StudentConcession.findOne({
    where: { enrollment_id: enrollmentId, fee_head_id: feeHeadId ?? null, is_active: true, kind },
  });
  if (same) throw new ApiError(409, 'This student already has this concession: edit it instead');
  const row = await StudentConcession.create({
    campus_id: campusId, session_id: sessionId, enrollment_id: enrollmentId,
    fee_head_id: feeHeadId ?? null, kind, mode, value: money(value), note: note?.trim() || null,
    approved_by_user_id: userId, is_active: true,
  });
  return dto(await StudentConcession.findByPk(row.id, { include: includes }));
};

const updateConcession = async ({ campusId, concessionId, data, userId }) => {
  const row = await StudentConcession.findOne({ where: { id: concessionId, campus_id: campusId } });
  if (!row) throw new ApiError(404, 'Concession not found');
  const next = {
    fee_head_id: data.feeHeadId !== undefined ? (data.feeHeadId ?? null) : row.fee_head_id,
    kind: data.kind ?? row.kind,
    mode: data.mode ?? row.mode,
    value: data.value !== undefined ? money(data.value) : money(row.value),
    note: data.note !== undefined ? (data.note?.trim() || null) : row.note,
    is_active: data.isActive !== undefined ? Boolean(data.isActive) : row.is_active,
  };
  await checkValues({ campusId, feeHeadId: next.fee_head_id, mode: next.mode, value: next.value });
  if (next.is_active) {
    const clash = await StudentConcession.findOne({
      where: {
        id: { [Op.ne]: row.id }, enrollment_id: row.enrollment_id, fee_head_id: next.fee_head_id, is_active: true, kind: next.kind,
      },
    });
    if (clash) throw new ApiError(409, 'This student already has this concession');
  }
  await row.update({ ...next, approved_by_user_id: userId });
  return dto(await StudentConcession.findByPk(row.id, { include: includes }));
};

module.exports = { listConcessions, createConcession, updateConcession };
