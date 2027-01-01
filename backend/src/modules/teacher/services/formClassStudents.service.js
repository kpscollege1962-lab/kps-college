const { Enrollment, Student, StudentContact } = require('../../../models');
const { teachingClasses } = require('../../../utils/runningClasses');
const ApiError = require('../../../utils/ApiError');
const { listMyFormMasterClasses } = require('../utils/formMaster');
const { savePersonPhoto, removePersonPhoto } = require('../../../utils/personPhoto');
const { updateStudent, getStudentById } = require('../../students/services/students.service');

// Class in-charge (= form master, the Period 1 teacher of a class + section) keeps the contact
// details of their class's students up to date. Name, father name and date of birth (and the
// office fields: GR No, gender, admission date) stay with the office.
const EDITABLE = [
  'b_form_no', 'religion', 'nationality', 'blood_group', 'address', 'domicile_district', 'email',
  'father_cnic', 'father_occupation', 'father_email', 'phone', 'contacts',
];
const LOCKED = ['full_name', 'father_name', 'date_of_birth', 'gr_no', 'gender', 'admission_date'];

// The session of a class taught now (a class belongs to one session; while two sessions are
// active the in-charge's classes may be in either).
const sessionOfClass = async (campusId, classGroupId) => {
  const c = (await teachingClasses(campusId)).get(classGroupId);
  if (!c) throw new ApiError(422, 'This class is not running in an active session');
  return c.sessionId;
};

// Own Period 1 only: a teacher covering Period 1 for a day (rota) is not the class in-charge.
const assertInCharge = async (userId, campusId, classGroupId, sectionId) => {
  const classes = await listMyFormMasterClasses(userId, campusId);
  const own = classes.some((c) => !c.viaRota && c.classGroupId === classGroupId && c.sectionId === sectionId);
  if (!own) throw new ApiError(403, 'Only the class in-charge (Period 1 teacher) of this class can change its students\' details');
};

const studentDto = (s) => {
  const j = s.toJSON();
  delete j.fee_family_code;
  delete j.user_id;
  return j;
};

// The class's students (active enrollments, class no order) with their full details + contacts.
const listFormClassStudents = async (userId, { campusId, classGroupId, sectionId }) => {
  await assertInCharge(userId, campusId, classGroupId, sectionId);
  const sessionId = await sessionOfClass(campusId, classGroupId);
  const rows = await Enrollment.findAll({
    where: { campus_id: campusId, session_id: sessionId, class_group_id: classGroupId, section_id: sectionId, status: 'active' },
    attributes: ['id', 'class_no', 'student_id'],
    include: [{ model: Student, as: 'student', required: true, include: [{ model: StudentContact, as: 'contacts', required: false }] }],
    order: [['class_no', 'ASC'], ['id', 'ASC']],
  });
  return rows.map((e) => {
    const student = studentDto(e.student);
    student.contacts = [...(student.contacts ?? [])].sort((a, b) => (b.is_primary - a.is_primary) || (a.id - b.id));
    return { enrollmentId: e.id, classNo: e.class_no, student };
  });
};

// The student's one active enrollment at that campus (any active session: a student has one)
// must be in a class + section the user is the in-charge of (404 / 403 otherwise).
const assertStudentOfMyClass = async (userId, studentId, campusId) => {
  const live = await teachingClasses(campusId);
  const enrollment = await Enrollment.findOne({
    where: { student_id: studentId, campus_id: campusId, class_group_id: [...live.keys()], status: 'active' },
    attributes: ['class_group_id', 'section_id'],
  });
  if (!enrollment) throw new ApiError(404, 'Student not found in this campus');
  await assertInCharge(userId, campusId, enrollment.class_group_id, enrollment.section_id);
};

const updateFormClassStudent = async (userId, studentId, campusId, data) => {
  const locked = LOCKED.filter((k) => data[k] !== undefined);
  if (locked.length) throw new ApiError(403, 'Name, father name and date of birth are changed by the school office only');
  await assertStudentOfMyClass(userId, studentId, campusId);
  const allowed = {};
  for (const k of EDITABLE) if (data[k] !== undefined) allowed[k] = data[k];
  await updateStudent(studentId, allowed);
  return studentDto(await getStudentById(studentId));
};

// Passport photo of a student of the in-charge's class (the browser has already set the background).
// Saved on the student like the office's Photos page (also the linked account's picture).
const saveFormClassPhoto = async (userId, studentId, campusId, file) => {
  await assertStudentOfMyClass(userId, studentId, campusId);
  const student = await Student.findByPk(studentId);
  await savePersonPhoto(student, file, 'students');
  return { photoUrl: student.photo_url };
};

const removeFormClassPhoto = async (userId, studentId, campusId) => {
  await assertStudentOfMyClass(userId, studentId, campusId);
  const student = await Student.findByPk(studentId);
  await removePersonPhoto(student);
  return { photoUrl: null };
};

module.exports = {
  listFormClassStudents, updateFormClassStudent, saveFormClassPhoto, removeFormClassPhoto, EDITABLE,
};
