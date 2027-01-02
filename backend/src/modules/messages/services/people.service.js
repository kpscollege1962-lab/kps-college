const { Student, StudentContact, Staff, StaffPhone, StaffPosting, Enrollment, AcademicSession } = require('../../../models');
const { currentOf } = require('../../fees/utils/movedOn');
const { waPhone, phoneProblem, goodEmail } = require('../utils/phone');

// Who a message goes to.
//   a student   -> the parent / guardian: the primary contact, else the father, else the first
//                  contact whose number can be used; the father's email, else the student's
//   a staff member -> the primary phone, else the first usable one; the staff email

const isFather = (label) => /father|\bwalid\b/i.test(String(label ?? ''));
const classText = (e) => [e?.classGroup?.name, e?.section?.name].filter(Boolean).join(' ');

const bestContact = (contacts) => {
  const list = [...(contacts ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary)
    || Number(isFather(b.label)) - Number(isFather(a.label)) || a.id - b.id);
  return list.find((c) => waPhone(c.phone)) ?? list[0] ?? null;
};

const personOf = (student, enrollment) => {
  const contact = bestContact(student.contacts);
  const className = classText(enrollment);
  return {
    audience: 'guardian',
    campusId: enrollment?.campus_id ?? null,
    studentId: student.id,
    name: contact?.name || student.father_name || `Parent of ${student.full_name}`,
    phone: contact?.phone ?? student.phone ?? null,
    email: goodEmail(student.father_email) ?? goodEmail(student.email),
    about: [student.full_name, className].filter(Boolean).join(', '),
    data: { student: student.full_name, class: className, father: student.father_name ?? '' },
  };
};

const STUDENT = ['id', 'full_name', 'father_name', 'gender', 'gr_no', 'phone', 'email', 'father_email'];

// student ids -> Map(student id -> who to write to, with the class the child is in now)
const guardiansOf = async (studentIds) => {
  const ids = [...new Set(studentIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const [students, current] = await Promise.all([
    Student.findAll({ where: { id: ids }, attributes: STUDENT, include: [{ model: StudentContact, as: 'contacts' }] }),
    currentOf(ids),
  ]);
  return new Map(students.map((s) => [s.id, personOf(s, current.get(s.id))]));
};

// staff ids -> Map(staff id -> who to write to)
const staffOf = async (staffIds, campusId = null) => {
  const ids = [...new Set(staffIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await Staff.findAll({ where: { id: ids }, attributes: ['id', 'full_name', 'gender', 'email'], include: [{ model: StaffPhone, as: 'phones' }] });
  return new Map(rows.map((s) => {
    const phone = bestContact(s.phones)?.phone ?? null;
    return [s.id, {
      audience: 'staff', campusId, staffId: s.id, name: s.full_name, phone, email: goodEmail(s.email), about: s.full_name,
      data: { name: s.full_name },
    }];
  }));
};

const openSessions = async () => (await AcademicSession.findAll({ where: { status: ['upcoming', 'active', 'closing'] }, attributes: ['id'], raw: true })).map((s) => s.id);

// active students of a campus (null = every campus), of one class when given
const activeStudentIds = async ({ campusId = null, classGroupId = null } = {}) => (await Enrollment.findAll({
  where: {
    status: 'active', session_id: await openSessions(),
    ...(campusId ? { campus_id: campusId } : {}), ...(classGroupId ? { class_group_id: classGroupId } : {}),
  },
  attributes: ['student_id'], raw: true,
})).map((e) => e.student_id);

const activePostings = async (campusId = null) => StaffPosting.findAll({
  where: { is_active: 1, ...(campusId ? { campus_id: campusId } : {}) }, attributes: ['staff_id', 'campus_id'], order: [['campus_id', 'ASC']], raw: true,
});

// Numbers that cannot be used: students whose parent cannot be reached, staff without a good phone.
const wrongNumbers = async ({ campusId = null, withStaff = true }) => {
  const people = await guardiansOf(await activeStudentIds({ campusId }));
  const students = [...people.values()].map((p) => ({ ...p, problem: phoneProblem(p.phone) })).filter((p) => p.problem)
    .map((p) => ({ studentId: p.studentId, campusId: p.campusId, student: p.data.student, father: p.data.father, class: p.data.class, name: p.name, phone: p.phone, problem: p.problem, email: p.email }));
  let staff = [];
  if (withStaff) {
    const posts = await activePostings(campusId);
    const list = await staffOf(posts.map((p) => p.staff_id));
    staff = [...list.values()].map((p) => ({ ...p, problem: phoneProblem(p.phone) })).filter((p) => p.problem)
      .map((p) => ({ staffId: p.staffId, campusId: posts.find((x) => x.staff_id === p.staffId)?.campus_id ?? null, name: p.name, phone: p.phone, problem: p.problem, email: p.email }));
  }
  return { students, staff, checked: people.size };
};

module.exports = { guardiansOf, staffOf, activeStudentIds, activePostings, wrongNumbers, classText };
