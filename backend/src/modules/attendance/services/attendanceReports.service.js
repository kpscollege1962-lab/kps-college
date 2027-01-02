const { Op } = require('sequelize');
const {
  AttendanceRecord, AttendanceSession, Section, ClassGroup, Student, StudentContact, Enrollment, AcademicSession,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { REGISTER_STATUSES, isMoved } = require('../utils/registerStudents');

// Each listed student's attendance up to `upTo` (submitted registers of this campus + session):
// days absent in a row ending on `upTo` (register days of the student, newest first), this month
// and this session (absent / leave / late / days marked) and the earlier days not present (date,
// status, reason; newest first). Used by the office "Absent students" list.
const historyOf = async ({ campusId, sessionId, studentIds, upTo }) => {
  if (!studentIds.length) return new Map();
  const rows = await AttendanceRecord.findAll({
    where: { student_id: studentIds },
    attributes: ['id', 'student_id', 'status', 'remarks'],
    include: [{
      model: AttendanceSession, as: 'attendanceSession', required: true, attributes: ['id', 'date'],
      where: { campus_id: campusId, session_id: sessionId, status: 'submitted', date: { [Op.lte]: upTo } },
    }],
  });
  const month = String(upTo).slice(0, 7);
  const blank = () => ({ days: 0, absent: 0, leave: 0, late: 0 });
  const out = new Map();
  for (const id of studentIds) out.set(id, { consecutive: 0, month: blank(), session: blank(), earlier: [] });
  const byStudent = new Map();
  for (const r of rows) {
    const list = byStudent.get(r.student_id) ?? [];
    list.push({ date: String(r.attendanceSession.date).slice(0, 10), status: r.status, remarks: r.remarks ?? null });
    byStudent.set(r.student_id, list);
  }
  for (const [id, list] of byStudent) {
    list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const h = out.get(id);
    for (const x of list) {
      for (const bucket of x.date.startsWith(month) ? [h.month, h.session] : [h.session]) {
        bucket.days += 1;
        if (['absent', 'leave', 'late'].includes(x.status)) bucket[x.status] += 1;
      }
      if (x.date < upTo && x.status !== 'present') h.earlier.push(x);
    }
    for (const x of list) { if (x.status !== 'absent') break; h.consecutive += 1; }
  }
  return out;
};

const getStatusListReport = async ({ campusId, sessionId, dateFrom, dateTo, statuses, withHistory = false }) => {
  const campusIdInt = parseInt(campusId);
  const academicSessionId = parseInt(sessionId);
  const statusFilter = statuses && statuses.length ? statuses : ['absent'];

  const records = await AttendanceRecord.findAll({
    where: { status: { [Op.in]: statusFilter } },
    include: [
      {
        model: AttendanceSession,
        as: 'attendanceSession',
        required: true,
        where: {
          campus_id: campusIdInt,
          session_id: academicSessionId,
          status: 'submitted',
          date: { [Op.between]: [dateFrom, dateTo] },
        },
        include: [
          {
            model: Section,
            as: 'section',
            required: true,
            include: [{ model: ClassGroup, as: 'classGroup', required: true }],
          },
        ],
      },
      {
        model: Student,
        as: 'student',
        required: true,
        include: [
          {
            model: StudentContact,
            as: 'contacts',
            attributes: ['id', 'label', 'name', 'phone', 'is_primary'],
          },
        ],
      },
    ],
    order: [
      [{ model: AttendanceSession, as: 'attendanceSession' }, 'date', 'ASC'],
      [
        { model: AttendanceSession, as: 'attendanceSession' },
        { model: Section, as: 'section' },
        { model: ClassGroup, as: 'classGroup' },
        'level', 'ASC',
      ],
    ],
  });

  const history = withHistory
    ? await historyOf({ campusId: campusIdInt, sessionId: academicSessionId, studentIds: [...new Set(records.map((r) => r.student.id))], upTo: dateTo })
    : null;

  return records.map((record) => ({
    ...(history ? { history: history.get(record.student.id) } : {}),
    date: record.attendanceSession.date,
    classGroupId: record.attendanceSession.section.classGroup.id,
    className: record.attendanceSession.section.classGroup.name,
    sectionId: record.attendanceSession.section.id,
    sectionName: record.attendanceSession.section.name,
    recordId: record.id,
    studentId: record.student.id,
    grNo: record.student.gr_no,
    studentName: record.student.full_name,
    fatherName: record.student.father_name,
    contacts: record.student.contacts.map((c) => ({
      id: c.id,
      label: c.label,
      name: c.name,
      phone: c.phone,
      isPrimary: Boolean(c.is_primary),
    })),
    status: record.status,
    remarks: record.remarks,
  }));
};

const listReportSections = async ({ campusId, sessionId }) => {
  const campusIdInt = parseInt(campusId);
  const academicSessionId = parseInt(sessionId);

  const classGroups = await ClassGroup.findAll({
    where: { campus_id: campusIdInt },
    include: [
      { model: Section, as: 'sections', required: true },
      { model: AcademicSession, as: 'session', required: true, where: { id: academicSessionId } },
    ],
    order: [['level', 'ASC']],
  });

  return classGroups.flatMap((classGroup) => classGroup.sections.map((section) => ({
    sectionId: section.id,
    sectionName: section.name,
    classGroupId: classGroup.id,
    className: classGroup.name,
  })));
};

const getClassRegisterReport = async ({ campusId, sessionId, sectionId, dateFrom, dateTo }) => {
  const campusIdInt = parseInt(campusId);
  const academicSessionId = parseInt(sessionId);
  const sectionIdInt = parseInt(sectionId);

  const section = await Section.findOne({
    where: { id: sectionIdInt },
    include: [{ model: ClassGroup, as: 'classGroup', required: true, where: { campus_id: campusIdInt } }],
  });
  if (!section) throw new ApiError(404, 'Section not found');

  const enrollments = await Enrollment.findAll({
    where: { section_id: sectionIdInt, status: REGISTER_STATUSES },
    include: [{ model: Student, as: 'student', required: true }],
  });
  const attendanceSessions = await AttendanceSession.findAll({
    where: {
      campus_id: campusIdInt,
      session_id: academicSessionId,
      section_id: sectionIdInt,
      status: 'submitted',
      date: { [Op.between]: [dateFrom, dateTo] },
    },
    order: [['date', 'ASC']],
  });

  const dates = attendanceSessions.map((s) => s.date);
  const sessionIdsByDate = Object.fromEntries(attendanceSessions.map((s) => [s.date, s.id]));
  const attendanceSessionIds = attendanceSessions.map((s) => s.id);

  const records = attendanceSessionIds.length
    ? await AttendanceRecord.findAll({
      where: { attendance_session_id: { [Op.in]: attendanceSessionIds } },
      attributes: ['attendance_session_id', 'student_id', 'status'],
      raw: true,
    })
    : [];

  // students promoted since: in the periods they were marked
  const marked = new Set(records.map((r) => r.student_id));
  const students = enrollments
    .filter((e) => !isMoved(e) || marked.has(e.student_id))
    .map((e) => e.student)
    .sort((a, b) => a.full_name.localeCompare(b.full_name));

  const statusByStudentAndSession = {};
  records.forEach((r) => {
    statusByStudentAndSession[`${r.student_id}_${r.attendance_session_id}`] = r.status;
  });

  const studentRows = students.map((student) => {
    const recordsByDate = {};
    const totals = { present: 0, absent: 0, late: 0, leave: 0 };

    dates.forEach((date) => {
      const sessId = sessionIdsByDate[date];
      const status = statusByStudentAndSession[`${student.id}_${sessId}`] ?? null;
      recordsByDate[date] = status;
      if (status) totals[status] += 1;
    });

    const percentage = dates.length > 0 ? Math.round((totals.present / dates.length) * 100) : 0;

    return {
      studentId: student.id,
      grNo: student.gr_no,
      studentName: student.full_name,
      recordsByDate,
      totals,
      percentage,
    };
  });

  return {
    section: { sectionId: section.id, sectionName: section.name, className: section.classGroup.name },
    dates,
    students: studentRows,
  };
};

module.exports = { getStatusListReport, listReportSections, getClassRegisterReport };
