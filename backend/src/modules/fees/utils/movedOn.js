const { Op } = require('sequelize');
const { Enrollment, AcademicSession, ClassGroup, Section, Campus, FeeChallan } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// Old dues follow the student (user, 2 Jan 2027). After promotion (or repeating the class) the old
// enrollment is "Session completed": nothing is collected in the old session any more. Its challans
// stay there to see and print; what is still owed on them is collected where the student is NOW
// (the current enrollment, session 2027) and goes as arrears into the next challan made there.
//
// moved on          a `completed` enrollment whose student has a current enrollment
// current enrollment the student's active one; not active anywhere = the newest not completed one
//                   (somebody who left school after the promotion still pays there)
// A completed enrollment without any current one (should not happen) keeps its own dues.

const INCLUDE = [
  { model: AcademicSession, as: 'session', attributes: ['id', 'name', 'start_date'] },
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
  { model: Section, as: 'section', attributes: ['id', 'name'] },
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
];
const ATTRIBUTES = ['id', 'student_id', 'campus_id', 'session_id', 'class_group_id', 'section_id', 'class_no', 'status'];

// student id -> the current enrollment
const currentOf = async (studentIds, transaction) => {
  const out = new Map();
  const ids = [...new Set(studentIds)];
  if (!ids.length) return out;
  const rows = await Enrollment.findAll({
    where: { student_id: ids, status: { [Op.ne]: 'completed' } }, attributes: ATTRIBUTES, include: INCLUDE, transaction,
  });
  const rank = (e) => [Number(e.status === 'active'), String(e.session?.start_date ?? ''), e.id];
  const newer = (a, b) => {
    const [x, y] = [rank(a), rank(b)];
    for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  };
  for (const e of rows) if (!out.has(e.student_id) || newer(e, out.get(e.student_id))) out.set(e.student_id, e);
  return out;
};

// Enrollments → Map(old enrollment id -> current enrollment), only the ones moved on.
const movedOn = async (enrollments, transaction) => {
  const done = enrollments.filter((e) => e.status === 'completed');
  const current = await currentOf(done.map((e) => e.student_id), transaction);
  return new Map(done.filter((e) => current.has(e.student_id)).map((e) => [e.id, current.get(e.student_id)]));
};

// Enrollments → Map(enrollment id -> the same student's old enrollments whose dues it takes over),
// oldest session first. Only for enrollments that ARE the current one.
const olderOf = async (enrollments, transaction) => {
  const out = new Map(enrollments.map((e) => [e.id, []]));
  const open = enrollments.filter((e) => e.status !== 'completed');
  if (!open.length) return out;
  const olds = await Enrollment.findAll({
    where: { student_id: [...new Set(open.map((e) => e.student_id))], status: 'completed' },
    attributes: ATTRIBUTES, include: INCLUDE, transaction,
  });
  if (!olds.length) return out;
  const current = await currentOf(olds.map((e) => e.student_id), transaction);
  olds.sort((a, b) => String(a.session?.start_date ?? '').localeCompare(String(b.session?.start_date ?? '')) || a.id - b.id);
  for (const old of olds) out.get(current.get(old.student_id)?.id)?.push(old);
  return out;
};

// A campus + session: which of its enrollments moved on (left out of every "to collect" list) and
// which old enrollments (any session, any campus) are collected here now.
// → { own: [enrollment ids collected here], old: Map(old enrollment id -> { old, current }) }
const collectScope = async ({ campusId, sessionId, classGroupId, sectionId }) => {
  const rows = await Enrollment.findAll({ where: { campus_id: campusId, session_id: sessionId }, attributes: ATTRIBUTES, include: INCLUDE });
  const gone = await movedOn(rows);
  const here = rows.filter((e) => !gone.has(e.id)
    && (!classGroupId || e.class_group_id === Number(classGroupId)) && (!sectionId || e.section_id === Number(sectionId)));
  const older = await olderOf(here);
  const old = new Map();
  for (const e of here) for (const o of older.get(e.id) ?? []) old.set(o.id, { old: o, current: e });
  return { own: here.map((e) => e.id), old };
};

const classOf = (e) => ({
  classGroupId: e.class_group_id, className: e.classGroup?.name ?? null, level: e.classGroup?.level ?? 0,
  sectionId: e.section_id, sectionName: e.section?.name ?? null, classNo: e.class_no,
});

// Where the student is now, for the screens ("Promoted to 9th · 2027").
const whereNow = (e) => ({
  enrollmentId: e.id, status: e.status,
  sessionId: e.session_id, sessionName: e.session?.name ?? null,
  campusId: e.campus_id, campusName: e.campus?.name ?? null,
  ...classOf(e),
});

// The campus a challan is handled at, for a counter at `campusId`: its own campus, or another one
// when it is an old due of a student who is NOW at this campus (the Female Campus's boys who moved
// to the Male Campus). The money then goes into the challan's own campus, like a family payment.
// A student who moved to the other campus pays there, not at the old campus any more (409).
const campusesOfChallans = async (challanIds, campusId, { paying = false } = {}) => {
  const ids = [...new Set(challanIds.map(Number))];
  const rows = await FeeChallan.findAll({
    where: { id: ids }, attributes: ['id', 'campus_id', 'challan_no', 'enrollment_id'],
    include: [{ model: Enrollment, as: 'enrollment', attributes: ATTRIBUTES }],
  });
  if (rows.length !== ids.length) throw new ApiError(404, 'Fee challan not found');
  const moved = await movedOn(rows.map((c) => c.enrollment).filter(Boolean));
  for (const c of rows) {
    const now = moved.get(c.enrollment_id);
    const here = now ? now.campus_id === campusId : c.campus_id === campusId;
    if (here) continue;
    if (c.campus_id !== campusId) throw new ApiError(404, 'Fee challan not found');
    if (paying) {
      throw new ApiError(409, `This student is now in ${now.classGroup?.name ?? 'a class'} at ${now.campus?.name ?? 'the other campus'} (${now.session?.name ?? 'the new session'}): ${c.challan_no} is paid there`);
    }
  }
  return new Map(rows.map((c) => [c.id, c.campus_id]));
};
const campusOfChallan = async (challanId, campusId, options) => (await campusesOfChallans([challanId], campusId, options)).get(Number(challanId));

module.exports = { currentOf, movedOn, olderOf, collectScope, classOf, whereNow, campusOfChallan, campusesOfChallans };
