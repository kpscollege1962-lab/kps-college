const { Op } = require('sequelize');
const { Enrollment, AttendanceRecord } = require('../../../models');
const { ACTIVE } = require('../../../utils/enrollmentStatus');
const { localToday } = require('../../rota/utils/localDate');

// The students of a class register. The registers of a class stay readable after its students were
// promoted (user, 2 Jan 2027): a promoted ("Session completed") / passed out student belongs to the
// registers of the days BEFORE the promotion, and to any register holding their mark; from the
// promotion on only the students still active in the class are marked. Left school / Transferred
// students are not listed (as before).
const MOVED = ['completed', 'passed_out'];
const REGISTER_STATUSES = [ACTIVE, ...MOVED];

const isMoved = (enrollment) => MOVED.includes(enrollment.status);
// was a student who moved on since still in the class on `day` (YYYY-MM-DD)?
const wasInClassOn = (enrollment, day) => Boolean(enrollment.status_changed_at)
  && day < localToday(new Date(enrollment.status_changed_at));

// The enrollments of a class that are on its register of `day`. marked = Set of the student ids
// with a mark on it.
const onRegisterOf = (enrollments, day, marked) => enrollments
  .filter((e) => !isMoved(e) || marked.has(e.student_id) || wasInClassOn(e, day));

// Does this register hold the mark of a student who moved on since? Then it is only to see and print.
const holdsMovedStudents = async (attendanceSession, transaction) => {
  const marks = await AttendanceRecord.findAll({
    where: { attendance_session_id: attendanceSession.id }, attributes: ['student_id'], raw: true, transaction,
  });
  return marks.length > 0 && (await Enrollment.count({
    where: { section_id: attendanceSession.section_id, status: MOVED, student_id: { [Op.in]: marks.map((m) => m.student_id) } }, transaction,
  })) > 0;
};

module.exports = { REGISTER_STATUSES, isMoved, onRegisterOf, holdsMovedStudents };
