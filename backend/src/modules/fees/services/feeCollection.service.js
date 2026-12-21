const { Op } = require('sequelize');
const {
  Enrollment, Student, StudentContact, ClassGroup, Section, FeeChallan, Campus,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, OPEN, getFeeSettings, localToday } = require('../utils/feeMath');
const { challanDto, detailIncludes, sortItems } = require('./feeChallans.service');
const { listConcessions } = require('./concessions.service');

// ── Counter: find a student ──────────────────────────────────────────────────────
// By name, GR no or class no; with what they owe now (open challans of the session).
// allCampuses: every campus (joining a brother / sister); each row then names its campus.
const searchStudents = async ({ campusId, sessionId, q, allCampuses = false, limit = 20 }) => {
  const text = String(q ?? '').trim();
  if (text.length < 1) return [];
  const enrollments = await Enrollment.findAll({
    where: { ...(allCampuses ? {} : { campus_id: campusId }), session_id: sessionId },
    include: [
      {
        model: Student, as: 'student', required: true, attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'],
        where: { [Op.or]: [{ full_name: { [Op.like]: `%${text}%` } }, { gr_no: { [Op.like]: `%${text}%` } }] },
      },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
      ...(allCampuses ? [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }] : []),
    ],
    order: [[{ model: Student, as: 'student' }, 'full_name', 'ASC']],
    limit,
  });
  const ids = enrollments.map((e) => e.id);
  const open = ids.length
    ? await FeeChallan.findAll({
      where: { enrollment_id: { [Op.in]: ids }, session_id: sessionId, status: { [Op.in]: OPEN } },
      attributes: ['enrollment_id', 'total_amount', 'paid_amount'],
    })
    : [];
  return enrollments.map((e) => ({
    enrollmentId: e.id,
    status: e.status,
    student: { id: e.student.id, fullName: e.student.full_name, fatherName: e.student.father_name, grNo: e.student.gr_no },
    class: { className: e.classGroup?.name ?? null, sectionName: e.section?.name ?? null, classNo: e.class_no },
    ...(allCampuses ? { campusId: e.campus_id, campusName: e.campus?.name ?? null, otherCampus: e.campus_id !== campusId } : {}),
    balance: money(open.filter((c) => c.enrollment_id === e.id)
      .reduce((sum, c) => sum + money(c.total_amount) - money(c.paid_amount), 0)),
  }));
};

// ── Counter: one student's fee account for the session ───────────────────────────
const studentAccount = async ({ campusId, sessionId, enrollmentId }) => {
  const enrollment = await Enrollment.findOne({
    where: { id: enrollmentId, campus_id: campusId, session_id: sessionId },
    include: [
      {
        model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'photo_url', 'date_of_birth', 'address'],
        include: [{ model: StudentContact, as: 'contacts', attributes: ['id', 'label', 'name', 'phone', 'is_primary', 'gender'] }],
      },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
  });
  if (!enrollment) throw new ApiError(404, 'Student not found in this session');

  const today = localToday();
  const [settings, challans, concessions] = await Promise.all([
    getFeeSettings(campusId),
    FeeChallan.findAll({
      where: { enrollment_id: enrollment.id, session_id: sessionId },
      include: detailIncludes().slice(1),
      order: [['year', 'DESC'], ['month', 'DESC']],
    }),
    listConcessions({ campusId, sessionId, enrollmentId: enrollment.id }),
  ]);
  const list = challans.map((c) => sortItems(challanDto(c, settings, today)));
  const live = list.filter((c) => c.status !== 'cancelled');
  const sumKind = (kind) => money(live.reduce((s, c) => s + c.items.filter((i) => i.kind === kind).reduce((t, i) => t + i.amount, 0), 0));

  return {
    enrollmentId: enrollment.id,
    enrollmentStatus: enrollment.status,
    student: {
      id: enrollment.student.id,
      fullName: enrollment.student.full_name,
      fatherName: enrollment.student.father_name,
      grNo: enrollment.student.gr_no,
      photoUrl: enrollment.student.photo_url ?? null,
      dateOfBirth: enrollment.student.date_of_birth ?? null,
      address: enrollment.student.address ?? null,
      contacts: (enrollment.student.contacts ?? [])
        .map((x) => ({ id: x.id, label: x.label, name: x.name, phone: x.phone, isPrimary: Boolean(x.is_primary) }))
        .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)),
    },
    class: {
      classGroupId: enrollment.class_group_id,
      className: enrollment.classGroup?.name ?? null,
      sectionId: enrollment.section_id,
      sectionName: enrollment.section?.name ?? null,
      classNo: enrollment.class_no,
    },
    totals: {
      charged: sumKind('fee'),
      concessions: -sumKind('concession'),
      fines: sumKind('fine'),
      paid: money(live.reduce((s, c) => s + c.paid, 0)),
      balance: money(live.reduce((s, c) => s + c.balance, 0)),
    },
    openChallans: list.filter((c) => OPEN.includes(c.status)),
    challans: list,
    concessions,
  };
};

module.exports = { searchStudents, studentAccount };
