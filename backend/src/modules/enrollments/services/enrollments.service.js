const { Op } = require('sequelize');
const { sequelize, Enrollment, Student, Section, ClassGroup, AcademicSession, Campus } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');

// status words shown to people (withdrawn = left the school)
const STATUS_LABEL = { active: 'Active', withdrawn: 'Left school', transferred: 'Transferred', passed_out: 'Passed out', completed: 'Session completed' };

// ── Get one ────────────────────────────────────────────────────────────────────

const getEnrollmentById = async (enrollmentId) => {
  const enrollment = await Enrollment.findByPk(enrollmentId, {
    include: [
      { model: ClassGroup, as: 'classGroup' },
      { model: Student, as: 'student' },
      { model: Section, as: 'section', required: false },
      { model: AcademicSession, as: 'session' },
    ],
  });
  if (!enrollment) throw new ApiError(404, 'Enrollment not found');
  return enrollment;
};

// ── List ───────────────────────────────────────────────────────────────────────

const listEnrollments = async ({ campusId, sessionId, classGroupId, sectionId, status, search, page = 1, limit = 20 }) => {
  const where = {};

  if (campusId) where.campus_id = parseInt(campusId);
  // a class belongs to ONE session: with a class picked, its own session counts (a teacher's class
  // of the other active session must not come up empty while the sidebar shows another session)
  if (sessionId && !classGroupId) where.session_id = parseInt(sessionId);
  if (classGroupId) where.class_group_id = parseInt(classGroupId);
  if (sectionId) where.section_id = parseInt(sectionId);
  if (status !== undefined) where.status = status;

  let studentWhere = {};
  let studentRequired = false;

  if (search) {
    studentWhere[Op.or] = [
      { full_name: { [Op.like]: `%${search}%` } },
      { gr_no: { [Op.like]: `%${search}%` } },
    ];
    studentRequired = true;
  }

  const offset = (page - 1) * limit;

  const { count, rows } = await Enrollment.findAndCountAll({
    where,
    include: [
      {
        model: Student,
        as: 'student',
        required: studentRequired,
        where: search ? studentWhere : undefined,
        attributes: ['id', 'full_name', 'gr_no', 'gender'],
      },
      {
        model: Campus,
        as: 'campus',
        attributes: ['id', 'name'],
      },
      {
        model: ClassGroup,
        as: 'classGroup',
        attributes: ['id', 'name', 'level'],
      },
      {
        model: Section,
        as: 'section',
        required: false,
        attributes: ['id', 'name'],
      },
    ],
    order: [['class_no', 'ASC']],
    limit,
    offset,
    distinct: true,
  });

  // the records tag a leaver "Took SLC" / a passed-out student "Character certificate" (the live
  // certificate, Jan 2027)
  const { certificatesOf } = require('../../cards/utils/certKinds');
  const gone = rows.filter((r) => ['withdrawn', 'transferred', 'passed_out'].includes(r.status));
  const certs = gone.length ? await certificatesOf(gone.map((r) => r.student_id)) : new Map();
  const data = rows.map((r) => {
    const c = certs.get(r.student_id);
    const cert = !c ? null : r.status === 'passed_out' ? c.character : c.slc;
    if (!cert || !gone.includes(r)) return r;
    return { ...r.toJSON(), certificate: { kind: r.status === 'passed_out' ? 'character' : 'slc', code: cert.code, issuedOn: cert.issuedOn } };
  });
  return { data, total: count, page, limit };
};

// ── Create ─────────────────────────────────────────────────────────────────────

const createEnrollment = async ({ campusId, sessionId, studentId, classGroupId, sectionId }, transaction = null) => {
  const campusIdInt     = parseInt(campusId);
  const sessionIdInt    = parseInt(sessionId);
  const studentIdInt    = parseInt(studentId);
  const classGroupIdInt = parseInt(classGroupId);

  // ── Validate session ───────────────────────────────────────────────────────
  const session = await AcademicSession.findByPk(sessionIdInt, { transaction });
  if (!session) throw new ApiError(404, 'Academic session not found');
  if (!['upcoming', 'active'].includes(session.status)) {
    throw new ApiError(422, 'New enrollments can only be created for upcoming or active sessions');
  }

  // ── Validate classGroup belongs to campusId + sessionId ────────────────────
  const classGroup = await ClassGroup.findOne({
    where: { id: classGroupIdInt, campus_id: campusIdInt, session_id: sessionIdInt },
    transaction,
  });
  if (!classGroup) throw new ApiError(404, 'Class not found for this campus and session');

  // ── Validate student ───────────────────────────────────────────────────────
  const student = await Student.findByPk(studentIdInt, { transaction });
  if (!student) throw new ApiError(404, 'Student not found');

  // ── ONE active enrollment per student, in any session (user, 27 Dec 2026) ──
  // Old enrollments stay as records; a student moves to the next session through Promotion.
  const existingEnrollment = await Enrollment.findOne({
    where: { student_id: studentIdInt, status: 'active' },
    include: [{ model: AcademicSession, as: 'session', attributes: ['id', 'name'] }],
    transaction,
  });
  if (existingEnrollment) {
    throw new ApiError(409, existingEnrollment.session_id === sessionIdInt
      ? 'This student already has an active enrollment in this session'
      : `This student is still active in session ${existingEnrollment.session?.name ?? ''}: promote them (Promotion) or mark that enrollment first`);
  }
  const markedHere = await Enrollment.findOne({
    where: { student_id: studentIdInt, session_id: sessionIdInt, campus_id: campusIdInt },
    transaction,
  });
  if (markedHere) {
    throw new ApiError(409, `This student already has an enrollment at this campus in this session, marked "${STATUS_LABEL[markedHere.status] ?? markedHere.status}". Set it back to Active instead of enrolling again.`);
  }

  // ── Resolve section ────────────────────────────────────────────────────────
  let resolvedSectionId;

  if (sectionId !== undefined && sectionId !== null) {
    // Client sent a sectionId — validate it
    const sectionIdInt = parseInt(sectionId);
    const section = await Section.findOne({
      where: { id: sectionIdInt, class_group_id: classGroupIdInt },
      transaction,
    });
    if (!section) throw new ApiError(404, 'Section not found for this class');
    if (section.name === null) {
      throw new ApiError(400, 'Cannot enroll into the default section directly. The section ID sent refers to an internal unsectioned placeholder.');
    }
    resolvedSectionId = sectionIdInt;
  } else {
    // No sectionId sent — class should be unsectioned, find the null section
    const nullSection = await Section.findOne({
      where: { class_group_id: classGroupIdInt, name: null },
      transaction,
    });
    if (!nullSection) {
      // Class has named sections but none was sent
      throw new ApiError(422, 'This class has sections. Please select a section to enroll the student into.');
    }
    resolvedSectionId = nullSection.id;
  }

  // ── Assign class_no (section-scoped) ──────────────────────────────────────
  const maxClassNo = await Enrollment.max('class_no', {
    where: {
      campus_id:      campusIdInt,
      session_id:     sessionIdInt,
      class_group_id: classGroupIdInt,
      section_id:     resolvedSectionId,
    },
    transaction,
  });
  const class_no = maxClassNo ? maxClassNo + 1 : 1;

  // ── Create enrollment ──────────────────────────────────────────────────────
  const created = await Enrollment.create({
    campus_id:      campusIdInt,
    session_id:     sessionIdInt,
    class_group_id: classGroupIdInt,
    student_id:     studentIdInt,
    section_id:     resolvedSectionId,
    class_no,
    status: 'active',
  }, { transaction });

  if (transaction) return;
  return getEnrollmentById(created.id);
};

// ── Delete ─────────────────────────────────────────────────────────────────────

// What is tied to one enrollment. An enrollment with any of these is never deleted: the student
// is marked Left school / Transferred instead, so marks, roll numbers, fees and attendance stay.
const RECORD_CHECKS = [
  ['examMarks', 'exam marks', 'SELECT COUNT(*) n FROM exam_marks WHERE enrollment_id = :id'],
  ['rollNumbers', 'exam roll numbers', 'SELECT COUNT(*) n FROM exam_candidates WHERE enrollment_id = :id'],
  ['feeChallans', 'fee challans', 'SELECT COUNT(*) n FROM fee_challans WHERE enrollment_id = :id'],
  ['concessions', 'fee concessions', 'SELECT COUNT(*) n FROM student_concessions WHERE enrollment_id = :id'],
  ['openingBalance', 'old dues (opening balance)', 'SELECT COUNT(*) n FROM fee_opening_balances WHERE enrollment_id = :id'],
  ['ownFees', 'own fee amounts', 'SELECT COUNT(*) n FROM student_fee_items WHERE enrollment_id = :id'],
  ['handIns', 'homework hand-ins', 'SELECT COUNT(*) n FROM homework_submissions WHERE enrollment_id = :id'],
  ['attendanceDays', 'attendance days',
    `SELECT COUNT(*) n FROM attendance_records r JOIN attendance_sessions a ON a.id = r.attendance_session_id
     WHERE r.student_id = :student AND a.campus_id = :campus AND a.session_id = :session`],
  ['libraryLoans', 'library loans', 'SELECT COUNT(*) n FROM library_loans WHERE enrollment_id = :id'],
  ['requests', 'leave / document requests', 'SELECT COUNT(*) n FROM student_requests WHERE enrollment_id = :id'],
  // the database would remove (or unlink) these silently with the enrollment
  ['classTests', 'class test marks', 'SELECT COUNT(*) n FROM class_test_marks WHERE enrollment_id = :id'],
  ['examFines', 'exam fines', 'SELECT COUNT(*) n FROM exam_fines WHERE enrollment_id = :id'],
  ['discipline', 'disciplinary records', 'SELECT COUNT(*) n FROM discipline_records WHERE enrollment_id = :id'],
  ['feeClearance', 'fee clearance', 'SELECT COUNT(*) n FROM fee_clearances WHERE enrollment_id = :id'],
];

const recordsOf = async (enrollmentId) => {
  const e = await getEnrollmentById(enrollmentId);
  const replacements = { id: e.id, student: e.student_id, campus: e.campus_id, session: e.session_id };
  const counts = await Promise.all(RECORD_CHECKS.map(([, , sql]) =>
    sequelize.query(sql, { replacements, type: sequelize.QueryTypes.SELECT }).then((r) => Number(r[0]?.n ?? 0))));
  const records = RECORD_CHECKS.map(([key, label], i) => ({ key, label, count: counts[i] })).filter((r) => r.count > 0);
  const [[fee], [lib]] = await Promise.all([
    sequelize.query(`SELECT COUNT(*) n, COALESCE(SUM(total_amount - paid_amount), 0) owed FROM fee_challans
      WHERE status IN ('unpaid','partial','overdue') AND (enrollment_id = :id
        ${e.status === 'completed' ? '' : "OR enrollment_id IN (SELECT id FROM enrollments WHERE student_id = :student AND status = 'completed')"})`, { replacements, type: sequelize.QueryTypes.SELECT }),
    sequelize.query('SELECT COUNT(*) n FROM library_loans WHERE student_id = :student AND returned_on IS NULL',
      { replacements, type: sequelize.QueryTypes.SELECT }),
  ]);
  return {
    enrollmentId: e.id,
    status: e.status,
    records,
    canDelete: records.length === 0,
    openChallans: Number(fee.n), feeOwed: Number(fee.owed),
    booksOut: Number(lib.n),
  };
};

// Delete = only a wrong entry (enrolled by mistake) with nothing tied to it.
const deleteEnrollment = async (enrollmentId) => {
  const info = await recordsOf(enrollmentId);
  if (!info.canDelete) {
    const list = info.records.map((r) => `${r.count} ${r.label}`).join(', ');
    throw new ApiError(409, `This enrollment has ${list}. Mark the student as Left school or Transferred instead: nothing is lost.`);
  }
  await Enrollment.destroy({ where: { id: enrollmentId } });
};

// Left school (withdrawn) / Transferred / back to Active. Nothing tied to the enrollment changes.
const setEnrollmentStatus = async (enrollmentId, { status, date, reason }, userId) => {
  const e = await getEnrollmentById(enrollmentId);
  if (e.status === status) throw new ApiError(422, `This enrollment is already "${STATUS_LABEL[status]}"`);
  if (status === 'active') {
    // one active enrollment per student, in any session
    const other = await Enrollment.findOne({
      where: { student_id: e.student_id, status: 'active', id: { [Op.ne]: e.id } },
      include: [{ model: Campus, as: 'campus', attributes: ['name'] }, { model: AcademicSession, as: 'session', attributes: ['name'] }],
    });
    if (other) {
      throw new ApiError(409, other.session_id === e.session_id
        ? `This student is already active at ${other.campus?.name ?? 'another campus'} in this session. Mark that enrollment first.`
        : `This student is active in session ${other.session?.name ?? ''} (${other.campus?.name ?? ''}). Only one enrollment can be active.`);
    }
    await e.update({ status, left_on: null, status_reason: null, status_changed_by: userId, status_changed_at: new Date() });
    // the student is staying after all: a closed fee account (fee clearance) is reopened, so the
    // student is billed again (the closing stays on record)
    const { FeeClearance } = require('../../../models');
    await FeeClearance.update(
      { status: 'reopened', reopened_by: userId, reopened_at: new Date(), reopen_reason: 'Enrollment set back to Active' },
      { where: { student_id: e.student_id, status: 'closed' } },
    );
  } else {
    const day = date || localToday();
    if (day > localToday()) throw new ApiError(422, 'The date cannot be in the future');
    await e.update({ status, left_on: day, status_reason: reason?.trim() || null, status_changed_by: userId, status_changed_at: new Date() });
  }
  return getEnrollmentById(enrollmentId);
};

// Move an active enrollment to another class / section of the same campus and session. The
// enrollment (and so its fees, roll numbers, marks) stays the same; it gets the next class no.
const changeEnrollmentClass = async (enrollmentId, { classGroupId, sectionId }) => {
  const e = await getEnrollmentById(enrollmentId);
  if (e.status !== 'active') throw new ApiError(422, 'Only an active enrollment can change class. Set it back to Active first.');
  const cg = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: e.campus_id, session_id: e.session_id } });
  if (!cg) throw new ApiError(404, 'Class not found for this campus and session');
  let section;
  if (sectionId) {
    section = await Section.findOne({ where: { id: sectionId, class_group_id: cg.id } });
    if (!section || section.name === null) throw new ApiError(404, 'Section not found for this class');
  } else {
    section = await Section.findOne({ where: { class_group_id: cg.id, name: null } });
    if (!section) throw new ApiError(422, 'This class has sections. Please pick a section.');
  }
  if (cg.id === e.class_group_id && section.id === e.section_id) throw new ApiError(422, 'The student is already in this class and section');
  await sequelize.transaction(async (transaction) => {
    const max = await Enrollment.max('class_no', {
      where: { campus_id: e.campus_id, session_id: e.session_id, class_group_id: cg.id, section_id: section.id },
      transaction,
    });
    await Enrollment.update({ class_group_id: cg.id, section_id: section.id, class_no: (max || 0) + 1 },
      { where: { id: e.id }, transaction });
  });
  return getEnrollmentById(enrollmentId);
};

// ── Search eligible students ───────────────────────────────────────────────────

const searchEligibleStudents = async ({ sessionId, q }) => {
  const session = await AcademicSession.findByPk(parseInt(sessionId));
  if (!session) throw new ApiError(404, 'Academic session not found');

  const studentWhere = {};
  if (q) {
    studentWhere[Op.or] = [
      { full_name: { [Op.like]: `%${q}%` } },
      { gr_no: { [Op.like]: `%${q}%` } },
    ];
  }

  const students = await Student.findAll({
    where: studentWhere,
    attributes: ['id', 'full_name', 'gr_no'],
    include: [
      {
        model: Enrollment,
        as: 'enrollments',
        required: false,
        where: {
          session_id: parseInt(sessionId),
          status: 'active',
        },
        attributes: ['id'],
      },
    ],
    limit: 15,
    order: [['full_name', 'ASC']],
  });

  return students.map(s => ({
    id: s.id,
    full_name: s.full_name,
    gr_no: s.gr_no,
    already_enrolled: s.enrollments.length > 0,
  }));
};

module.exports = { listEnrollments, getEnrollmentById, createEnrollment, deleteEnrollment, searchEligibleStudents, recordsOf, setEnrollmentStatus, changeEnrollmentClass };
