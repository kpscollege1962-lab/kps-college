// Profile → Photos: the office takes / uploads passport photos of a campus's students (class by
// class, for roll number slips, admit cards, DMCs) and staff. Photos only: no other edits.
// The browser has already made the background white (PhotoUploadDialog).
const {
  ClassGroup, Section, Enrollment, Student, Staff, StaffPosting,
} = require('../../../models');
const { currentSession } = require('../../../utils/currentSession');
const ApiError = require('../../../utils/ApiError');
const { savePersonPhoto, removePersonPhoto } = require('../../../utils/personPhoto');

// The session of the sidebar switch (sessionId), else the current one.
const activeSession = async (campusId, sessionId = null) => {
  const { AcademicSession } = require('../../../models');
  const s = sessionId ? await AcademicSession.findByPk(sessionId) : await currentSession(campusId);
  if (!s) throw new ApiError(422, 'There is no active session');
  return s;
};

const classesOf = (campusId, sessionId) => ClassGroup.findAll({
  where: { campus_id: campusId, session_id: sessionId },
  attributes: ['id', 'name', 'level', 'academic_level'],
  include: [{ model: Section, as: 'sections', attributes: ['id', 'name'], required: false }],
  order: [['level', 'ASC'], ['name', 'ASC'], [{ model: Section, as: 'sections' }, 'name', 'ASC']],
});

const matches = (search, ...values) => {
  const q = String(search ?? '').trim().toLowerCase();
  return !q || values.some((v) => String(v ?? '').toLowerCase().includes(q));
};

const summary = (rows) => ({ total: rows.length, withPhoto: rows.filter((r) => r.photoUrl).length });

// kind 'students' (active session, filters classGroupId → sectionId) or 'staff' (active postings).
// missing = only the people without a photo; the counts are of the whole list before that filter.
const listPhotos = async ({ campusId, sessionId, kind = 'students', classGroupId, sectionId, missing, search }) => {
  const session = await activeSession(campusId, sessionId);
  const classes = await classesOf(campusId, session.id);
  let rows;
  if (kind === 'staff') {
    const postings = await StaffPosting.findAll({
      where: { campus_id: campusId, is_active: 1 },
      attributes: ['id', 'employee_no'],
      include: [{ model: Staff, as: 'staff', required: true, attributes: ['id', 'full_name', 'father_name', 'gender', 'photo_url'] }],
    });
    const seen = new Set();
    rows = postings.filter((p) => !seen.has(p.staff.id) && seen.add(p.staff.id)).map((p) => ({
      id: p.staff.id,
      name: p.staff.full_name,
      fatherName: p.staff.father_name,
      code: p.employee_no,
      photoUrl: p.staff.photo_url,
      sortName: String(p.staff.getDataValue('full_name') ?? ''),
    })).sort((a, b) => a.sortName.localeCompare(b.sortName)).map(({ sortName, ...r }) => r); // eslint-disable-line no-unused-vars
  } else {
    const where = { campus_id: campusId, session_id: session.id, status: 'active' };
    if (classGroupId) where.class_group_id = classGroupId;
    if (sectionId) where.section_id = sectionId;
    const enrolments = await Enrollment.findAll({
      where,
      attributes: ['id', 'class_no', 'class_group_id', 'section_id'],
      include: [
        { model: Student, as: 'student', required: true, attributes: ['id', 'gr_no', 'full_name', 'father_name', 'gender', 'photo_url'] },
        { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
        { model: Section, as: 'section', attributes: ['id', 'name'] },
      ],
      order: [
        [{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'],
        [{ model: ClassGroup, as: 'classGroup' }, 'name', 'ASC'],
        [{ model: Section, as: 'section' }, 'name', 'ASC'],
        ['class_no', 'ASC'],
      ],
    });
    rows = enrolments.map((e) => ({
      id: e.student.id,
      name: e.student.full_name,
      fatherName: e.student.father_name,
      code: e.student.gr_no,
      classNo: e.class_no,
      classGroupId: e.class_group_id,
      sectionId: e.section_id,
      className: e.classGroup?.name ?? null,
      sectionName: e.section?.name ?? null,
      photoUrl: e.student.photo_url,
    }));
  }
  rows = rows.filter((r) => matches(search, r.name, r.fatherName, r.code));
  const counts = summary(rows);
  if (missing) rows = rows.filter((r) => !r.photoUrl);
  return {
    session: { id: session.id, name: session.name },
    classes: classes.map((c) => ({ id: c.id, name: c.name, academicLevel: c.academic_level, sections: (c.sections ?? []).map((s) => ({ id: s.id, name: s.name })) })),
    counts,
    rows,
  };
};

// The person must belong to the campus: a student enrolled there (any session), a staff member posted there.
const personAt = async (campusId, kind, id) => {
  if (kind === 'staff') {
    const posted = await StaffPosting.findOne({ where: { campus_id: campusId, staff_id: id }, attributes: ['id'] });
    const staff = posted ? await Staff.findByPk(id) : null;
    if (!staff) throw new ApiError(404, 'This staff member is not at this campus');
    return staff;
  }
  const enrolled = await Enrollment.findOne({ where: { campus_id: campusId, student_id: id }, attributes: ['id'] });
  const student = enrolled ? await Student.findByPk(id) : null;
  if (!student) throw new ApiError(404, 'This student is not at this campus');
  return student;
};

const savePhoto = async ({ campusId, kind, id, file }) => {
  const person = await personAt(campusId, kind, id);
  await savePersonPhoto(person, file, kind === 'staff' ? 'staff' : 'students');
  return { photoUrl: person.photo_url };
};

const removePhoto = async ({ campusId, kind, id }) => {
  const person = await personAt(campusId, kind, id);
  await removePersonPhoto(person);
  return { photoUrl: null };
};

module.exports = { listPhotos, savePhoto, removePhoto };
