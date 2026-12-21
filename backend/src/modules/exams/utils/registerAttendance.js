const { AttendanceSession, AttendanceRecord } = require('../../../models');

// Exam attendance comes from the DAILY REGISTER the form master already takes (attendance
// module): on a paper's day, a student marked Absent or on Leave in their section's register did
// not sit the paper; Present / Late did. Nothing is taken twice.

// { sectionId → { status: draft | submitted, byStudent: Map(studentId → { status, remarks }) } }
// `exam`: an exam whose attendance_from_register is false (step 43) uses no register (empty map):
// every student counts present unless the award list says otherwise.
const registersOn = async ({ campusId, sessionId, sectionIds, date, exam }) => {
  const out = new Map();
  if (exam && exam.attendance_from_register === false) return out;
  if (!date || !sectionIds?.length) return out;
  const sessions = await AttendanceSession.findAll({
    where: { campus_id: campusId, session_id: sessionId, section_id: [...new Set(sectionIds)], date },
    include: [{ model: AttendanceRecord, as: 'records', attributes: ['student_id', 'status', 'remarks'] }],
  });
  for (const s of sessions) {
    out.set(s.section_id, {
      status: s.status,
      byStudent: new Map((s.records ?? []).map((r) => [r.student_id, { status: r.status, remarks: r.remarks }])),
    });
  }
  return out;
};

const LABEL = { present: 'Present', absent: 'Absent', late: 'Late', leave: 'Leave' };

// a register line -> the exam attendance it means: { attendance: present | absent, note }
const examAttendanceOf = (rec) => {
  if (!rec) return null;
  if (rec.status === 'absent' || rec.status === 'leave') {
    const why = rec.remarks ? `: ${rec.remarks}` : '';
    return { attendance: 'absent', note: `${rec.status === 'leave' ? 'On leave' : 'Absent'} in the daily register${why}` };
  }
  return { attendance: 'present', note: null };
};

module.exports = { registersOn, examAttendanceOf, REGISTER_LABEL: LABEL };
