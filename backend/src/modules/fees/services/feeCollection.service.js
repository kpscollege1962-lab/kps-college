const { Op } = require('sequelize');
const {
  Enrollment, Student, StudentContact, ClassGroup, Section, FeeChallan, Campus, sequelize,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { money, OPEN, getFeeSettings, localToday } = require('../utils/feeMath');
const { movedOn, olderOf, whereNow } = require('../utils/movedOn');
const { challanDto, oldDueDto, detailIncludes, sortItems } = require('./feeChallans.service');
const { listConcessions } = require('./concessions.service');

// ── Counter: find a student ──────────────────────────────────────────────────────
// By name or GR no; with what they owe now (open challans of this enrollment and the old dues of
// the session they moved on from). Students promoted to another session are not offered here any
// more: they come back in `moved` with where they are now, only to tell the office.
// allCampuses: every campus (joining a brother / sister); each row then names its campus.
const searchStudents = async ({ campusId, sessionId, q, allCampuses = false, limit = 20 }) => {
  const text = String(q ?? '').trim();
  if (text.length < 1) return { students: [], moved: [] };
  // another enrollment that is not completed = the student moved on (utils/movedOn.js)
  const elsewhere = "EXISTS (SELECT 1 FROM enrollments cur WHERE cur.student_id = `Enrollment`.`student_id` AND cur.status <> 'completed')";
  const find = (only, max) => Enrollment.findAll({
    where: {
      ...(allCampuses ? {} : { campus_id: campusId }), session_id: sessionId,
      ...(only === 'moved'
        ? { status: 'completed', [Op.and]: [sequelize.literal(elsewhere)] }
        : { [Op.or]: [{ status: { [Op.ne]: 'completed' } }, sequelize.literal(`NOT ${elsewhere}`)] }),
    },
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
    limit: max,
  });
  const [enrollments, gone] = await Promise.all([find('here', limit), find('moved', 5)]);
  const [older, now] = await Promise.all([olderOf(enrollments), movedOn(gone)]);
  const idsOf = (e) => [e.id, ...(older.get(e.id) ?? []).map((o) => o.id)];
  const ids = enrollments.flatMap(idsOf);
  const open = ids.length
    ? await FeeChallan.findAll({
      where: { enrollment_id: { [Op.in]: ids }, status: { [Op.in]: OPEN } },
      attributes: ['enrollment_id', 'total_amount', 'paid_amount'],
    })
    : [];
  const students = enrollments.map((e) => ({
    enrollmentId: e.id,
    status: e.status,
    student: { id: e.student.id, fullName: e.student.full_name, fatherName: e.student.father_name, grNo: e.student.gr_no },
    class: { className: e.classGroup?.name ?? null, sectionName: e.section?.name ?? null, classNo: e.class_no },
    ...(allCampuses ? { campusId: e.campus_id, campusName: e.campus?.name ?? null, otherCampus: e.campus_id !== campusId } : {}),
    balance: money(open.filter((c) => idsOf(e).includes(c.enrollment_id))
      .reduce((sum, c) => sum + money(c.total_amount) - money(c.paid_amount), 0)),
  }));
  const moved = gone.filter((e) => now.has(e.id)).map((e) => ({
    student: { id: e.student.id, fullName: e.student.full_name, grNo: e.student.gr_no }, now: whereNow(now.get(e.id)),
  }));
  return { students, moved };
};

// ── Counter: one student's fee account for the session ───────────────────────────
// The current enrollment also collects what is still owed on the old session's challans
// (openChallans, each with `fromSession`; `earlierChallans` = every challan of the old sessions).
// An enrollment the student moved on from (promoted): `movedTo` says where; its challans are only
// history here, openChallans is empty (nothing is collected in the old session).
const studentAccount = async ({ campusId, sessionId, enrollmentId }) => {
  // another session picked while this student is open: the same student's enrollment there
  const asked = await Enrollment.findByPk(enrollmentId, { attributes: ['id', 'student_id', 'campus_id', 'session_id'] });
  const same = asked && asked.session_id !== Number(sessionId)
    ? await Enrollment.findOne({ where: { student_id: asked.student_id, campus_id: campusId, session_id: sessionId }, attributes: ['id'], order: [['id', 'DESC']] })
    : null;
  const enrollment = await Enrollment.findOne({
    where: { id: same?.id ?? enrollmentId, campus_id: campusId, session_id: sessionId },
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
  const movedTo = (await movedOn([enrollment])).get(enrollment.id) ?? null;
  const olds = (await olderOf([enrollment])).get(enrollment.id) ?? [];
  const oldById = new Map(olds.map((o) => [o.id, { old: o, current: enrollment }]));
  const [settings, challans, concessions, earlier] = await Promise.all([
    getFeeSettings(campusId),
    FeeChallan.findAll({
      where: { enrollment_id: enrollment.id, session_id: sessionId },
      include: detailIncludes().slice(1),
      order: [['year', 'DESC'], ['month', 'DESC']],
    }),
    listConcessions({ campusId, sessionId, enrollmentId: enrollment.id }),
    olds.length ? FeeChallan.findAll({
      where: { enrollment_id: olds.map((o) => o.id) }, include: detailIncludes().slice(1), order: [['year', 'DESC'], ['month', 'DESC'], ['id', 'DESC']],
    }) : [],
  ]);
  const settingsOf = new Map([[campusId, settings]]);
  for (const o of olds) if (!settingsOf.has(o.campus_id)) settingsOf.set(o.campus_id, await getFeeSettings(o.campus_id));
  const earlierList = earlier.map((c) => sortItems(oldDueDto(c, settingsOf.get(c.campus_id), oldById.get(c.enrollment_id), campusId, today)));
  const oldOpen = earlierList.filter((c) => OPEN.includes(c.status));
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
      // everything owed now: this session's challans + the old session's
      balance: money([...live, ...oldOpen].reduce((s, c) => s + c.balance, 0)),
      oldDues: money(oldOpen.reduce((s, c) => s + c.balance, 0)),
    },
    movedTo: movedTo ? whereNow(movedTo) : null,
    openChallans: movedTo ? [] : [...list.filter((c) => OPEN.includes(c.status)), ...oldOpen],
    challans: list,
    earlierChallans: earlierList,
    concessions,
  };
};

module.exports = { searchStudents, studentAccount };
