// Cards & certificates: the details that fill a design's {fields} for students and staff.
// One query per kind for a whole class / campus (never one query per person).
const {
  Campus, ClassGroup, Section, Enrollment, Student, StudentContact, Staff, StaffPhone,
  StaffPosting, UserRoleCampus, Role, WebsiteContent,
} = require('../../../models');
const { currentSession } = require('../../../utils/currentSession');
const ApiError = require('../../../utils/ApiError');
const { ROLE_ENTRIES } = require('../../../constants/roles');
const { getPrintBranding } = require('../../campus-branding/services/campusBranding.service');
const { merge } = require('../../website/utils/defaults');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const day = (d) => (d ? String(d).slice(0, 10) : null);
// 2012-01-10 -> "10/01/2012"
const shortDate = (d) => {
  const v = day(d);
  if (!v) return '';
  const [y, m, dd] = v.split('-');
  return `${dd}/${m}/${y}`;
};
// 2012-01-10 -> "10 January 2012"
const longDate = (d) => {
  const v = day(d);
  if (!v) return '';
  const [y, m, dd] = v.split('-').map(Number);
  return `${dd} ${MONTHS[m - 1]} ${y}`;
};
const ordinal = (n) => {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' })[n % 10] ?? 'th'}`;
};
// class "3" -> "3rd", named classes ("Nursery") stay as they are
const classText = (name) => (/^\d+$/.test(String(name ?? '').trim()) ? ordinal(Number(name)) : String(name ?? ''));

const ROLE_ORDER = ['PRINCIPAL', 'CAMPUS_ADMIN', 'CHIEF_PROCTOR', 'EXAM_CONTROLLER', 'ACCOUNTANT', 'RECEPTIONIST', 'LIBRARIAN', 'PRO', 'TEACHER'];
const roleLabel = (name) => ROLE_ENTRIES.find((r) => r.name === name)?.label ?? '';

const activeSession = async (campusId) => {
  const s = await currentSession(campusId);
  if (!s) throw new ApiError(422, 'There is no active session');
  return s;
};

// What every card of a campus shares: school, campus, session, letterhead / watermark pictures.
const commonData = async (campusId, session) => {
  const [campus, branding, content] = await Promise.all([
    Campus.findByPk(campusId, { attributes: ['id', 'name', 'address', 'phone', 'email'] }),
    getPrintBranding(campusId).catch(() => ({})),
    WebsiteContent.findAll({ where: { section: ['general', 'contact'] } }),
  ]);
  if (!campus) throw new ApiError(404, 'Campus not found');
  const g = merge('general', content.find((r) => r.section === 'general')?.data);
  // empty campus address / phone: the school's contact details from Website → Page content
  const contact = merge('contact', content.find((r) => r.section === 'contact')?.data);
  return {
    school_name: g.schoolName || 'Khyber Public School And College',
    school_short: g.shortName || 'KPS',
    campus_name: campus.name ?? '',
    campus_address: campus.address || contact.address || '',
    campus_phone: campus.phone || (contact.phones ?? []).join(' / ') || '',
    campus_email: campus.email || contact.email || '',
    session: session?.name ?? '',
    letterhead: branding.timetableTitleUrl || branding.assignmentTitleUrl || '',
    // every header / title picture of the campus, so a design picks the one it wants (27 Dec 2026)
    title_english: branding.titles?.english || '',
    title_urdu: branding.titles?.urdu || '',
    title_combined: branding.titles?.combined || '',
    campus_footer: branding.footerText || '',
    watermark: branding.watermarkUrl || '',
  };
};

const primaryPhone = (list) => {
  const rows = [...(list ?? [])].sort((a, b) => Number(b.is_primary) - Number(a.is_primary));
  return rows[0]?.phone ?? '';
};

const STUDENT_ATTRS = ['id', 'gr_no', 'full_name', 'father_name', 'gender', 'date_of_birth', 'blood_group', 'address', 'admission_date', 'b_form_no', 'religion', 'photo_url'];
const studentIncludes = () => [
  {
    model: Student, as: 'student', required: true,
    attributes: STUDENT_ATTRS,
    include: [{ model: StudentContact, as: 'contacts', attributes: ['phone', 'is_primary'], required: false }],
  },
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
  { model: Section, as: 'section', attributes: ['id', 'name'] },
];
const LEFT = ['withdrawn', 'transferred', 'passed_out'];

// The card details of one enrollment's student. Leaving fields (leaving certificates) are filled
// for a student who left (`leaving_date` empty for a current student: the issue fills it in).
const studentRow = (e) => {
  const s = e.student;
  const cls = classText(e.classGroup?.name);
  return {
    name: s.full_name ?? '',
    father_name: s.father_name ?? '',
    photo: s.photo_url ?? '',
    gender: s.gender === 'female' ? 'Female' : s.gender === 'male' ? 'Male' : '',
    dob: shortDate(s.date_of_birth),
    dob_long: longDate(s.date_of_birth),
    address: s.address ?? '',
    phone: primaryPhone(s.contacts),
    blood_group: s.blood_group ?? '',
    religion: s.religion ?? '',
    class: [cls, e.section?.name].filter(Boolean).join(' '),
    class_name: cls,
    section: e.section?.name ?? '',
    roll_no: e.class_no != null ? String(e.class_no) : '',
    gr_no: s.gr_no ?? '',
    b_form: s.b_form_no ?? '',
    admission_date: shortDate(s.admission_date),
    // leaving certificate: when and why the student left (empty for a current student: the issue
    // fills the date in)
    leaving_date: LEFT.includes(e.status) ? shortDate(e.left_on) : '',
    leaving_date_long: LEFT.includes(e.status) ? longDate(e.left_on) : '',
    leaving_reason: LEFT.includes(e.status) ? (e.status_reason ?? '') : '',
    // used for sorting / the picker; not a field
    _sort: [e.classGroup?.name ?? '', e.section?.name ?? '', String(e.class_no ?? 0).padStart(4, '0')].join('|'),
    // where the student is (the designer's "Preview a person" loads real exam / fee lists with it); not a field
    _ctx: { enrollmentId: e.id, classGroupId: e.class_group_id, sectionId: e.section_id },
  };
};

// Students of the campus in the active session (ids = only those). Returns Map(studentId -> data).
// `leavers` (leaving certificates): also the students who LEFT this campus (Left school /
// Transferred, any session) and are not active anywhere, with the class they left from.
// Two sessions may be active together (a class held back at promotion): every student with an
// active enrollment in an active session counts, and their card prints THEIR session.
// leavers: true = Left school / Transferred (SLC), or a list of statuses (['passed_out'] for the
// character certificate); current: false = only the leavers (no current student).
const leaverStatuses = (leavers) => (Array.isArray(leavers) ? leavers : leavers ? ['withdrawn', 'transferred'] : null);
const studentsData = async (campusId, session, ids = null, { leavers = false, current = true } = {}) => {
  const statuses = leaverStatuses(leavers);
  if (!current) return statuses ? leaversData(campusId, ids, statuses) : new Map();
  const { sessionIdsFor } = require('../../../utils/currentSession');
  const { AcademicSession } = require('../../../models');
  const active = await sessionIdsFor(null);
  const sessionIds = active.length ? active : [session.id];
  const names = new Map((await AcademicSession.findAll({ where: { id: sessionIds }, attributes: ['id', 'name'] })).map((x) => [x.id, x.name]));
  const where = { campus_id: campusId, session_id: sessionIds, status: 'active' };
  if (ids) where.student_id = ids;
  const rows = await Enrollment.findAll({
    where,
    attributes: ['id', 'student_id', 'session_id', 'class_no', 'class_group_id', 'section_id', 'status', 'left_on', 'status_reason'],
    include: studentIncludes(),
  });
  const out = new Map();
  for (const e of rows) out.set(e.student.id, { ...studentRow(e), ...(sessionIds.length > 1 ? { session: names.get(e.session_id) ?? '' } : {}) });
  if (statuses) for (const [id, d] of await leaversData(campusId, ids, statuses)) if (!out.has(id)) out.set(id, d);
  return out;
};

// The student's details with the class of ONE enrollment, whatever its status (a fee card belongs to
// its enrollment: after promotion the old one still says the old class). Map(enrollmentId -> data).
const enrollmentsData = async (ids) => {
  const rows = ids.length ? await Enrollment.findAll({
    where: { id: ids },
    attributes: ['id', 'student_id', 'class_no', 'class_group_id', 'section_id', 'status', 'left_on', 'status_reason'],
    include: studentIncludes(),
  }) : [];
  return new Map(rows.filter((e) => e.student).map((e) => [e.id, studentRow(e)]));
};

// Students who left this campus and are not active anywhere: their latest Left / Transferred
// enrollment here. Map(studentId -> data with _left { on, reason, status }).
// statuses: which leavers (default every kind: Left school, Transferred, Passed out)
// (the student's LATEST leaving here decides: a student who passed out is not an SLC leaver
// because of an older "Left school")
const leaversData = async (campusId, ids = null, statuses = LEFT) => {
  const where = { campus_id: campusId, status: LEFT };
  if (ids) where.student_id = ids;
  const rows = await Enrollment.findAll({
    where,
    attributes: ['id', 'student_id', 'class_no', 'class_group_id', 'section_id', 'status', 'left_on', 'status_reason'],
    include: studentIncludes(),
    order: [['left_on', 'DESC'], ['id', 'DESC']],
  });
  if (!rows.length) return new Map();
  const active = new Set((await Enrollment.findAll({
    where: { student_id: [...new Set(rows.map((e) => e.student_id))], status: 'active' }, attributes: ['student_id'], raw: true,
  })).map((r) => r.student_id));
  const out = new Map();
  const seen = new Set();
  for (const e of rows) {
    if (active.has(e.student_id) || seen.has(e.student_id)) continue;
    seen.add(e.student_id);
    if (!statuses.includes(e.status)) continue;
    out.set(e.student_id, { ...studentRow(e), _left: { on: day(e.left_on), reason: e.status_reason ?? null, status: e.status } });
  }
  return out;
};

// Staff posted at the campus (ids = only those). Returns Map(staffId -> data).
const staffData = async (campusId, ids = null) => {
  const where = { campus_id: campusId, is_active: 1 };
  if (ids) where.staff_id = ids;
  const postings = await StaffPosting.findAll({
    where,
    attributes: ['id', 'staff_id', 'employee_no', 'joining_date'],
    include: [{
      model: Staff, as: 'staff', required: true,
      attributes: ['id', 'user_id', 'full_name', 'father_name', 'gender', 'date_of_birth', 'cnic', 'address', 'photo_url'],
      include: [{ model: StaffPhone, as: 'phones', attributes: ['phone', 'is_primary'], required: false }],
    }],
  });
  const userIds = postings.map((p) => p.staff.user_id).filter(Boolean);
  const roles = userIds.length ? await UserRoleCampus.findAll({
    where: { user_id: userIds, campus_id: campusId, is_active: 1 },
    attributes: ['user_id'],
    include: [{ model: Role, as: 'role', attributes: ['name'] }],
  }) : [];
  const roleOf = new Map();
  for (const r of roles) {
    const name = r.role?.name;
    const cur = roleOf.get(r.user_id);
    if (!ROLE_ORDER.includes(name)) continue;
    if (!cur || ROLE_ORDER.indexOf(name) < ROLE_ORDER.indexOf(cur)) roleOf.set(r.user_id, name);
  }
  const out = new Map();
  for (const p of postings) {
    const s = p.staff;
    if (out.has(s.id)) continue;
    out.set(s.id, {
      name: s.full_name ?? '',
      father_name: s.father_name ?? '',
      photo: s.photo_url ?? '',
      gender: s.gender === 'female' ? 'Female' : s.gender === 'male' ? 'Male' : '',
      dob: shortDate(s.date_of_birth),
      dob_long: longDate(s.date_of_birth),
      address: s.address ?? '',
      phone: primaryPhone(s.phones),
      cnic: s.cnic ?? '',
      employee_no: p.employee_no ?? '',
      joining_date: shortDate(p.joining_date),
      role: roleLabel(roleOf.get(s.user_id)) || 'Staff',
      _sort: String(s.getDataValue('full_name') ?? ''),
    });
  }
  return out;
};

// Details of the given people (type 'student' | 'staff'): Map(id -> data incl. the common part).
// A person not at the campus is simply missing from the map.
// `leavers`: students who left the campus count too (leaving certificates).
const peopleData = async (campusId, type, ids = null, { leavers = false, current = true } = {}) => {
  const session = await activeSession(campusId);
  const [common, people] = await Promise.all([
    commonData(campusId, session),
    type === 'staff' ? staffData(campusId, ids) : studentsData(campusId, session, ids, { leavers, current }),
  ]);
  const out = new Map();
  for (const [id, d] of people) out.set(id, { ...common, ...d });
  return { session, map: out };
};

module.exports = { activeSession, commonData, peopleData, studentsData, enrollmentsData, leaversData, shortDate, longDate, day };
