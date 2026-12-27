// The session the school works in now. Two sessions may be ACTIVE at the same time (user,
// 27 Dec 2026): the old one until its students are promoted, the new one after. So the current
// session of a campus = the OLDEST active session that still has active students there (every
// campus when campusId is null); none has = the newest active one. Only one active session = it.
// null when no session is active.
const currentSession = async (campusId = null, { transaction } = {}) => {
  const { AcademicSession, Enrollment } = require('../models');
  const actives = await AcademicSession.findAll({ where: { status: 'active' }, order: [['start_date', 'ASC'], ['id', 'ASC']], transaction });
  if (actives.length <= 1) return actives[0] ?? null;
  for (const s of actives) {
    const has = await Enrollment.findOne({
      where: { session_id: s.id, status: 'active', ...(campusId ? { campus_id: campusId } : {}) },
      attributes: ['id'], transaction,
    });
    if (has) return s;
  }
  return actives[actives.length - 1];
};

// A student's one active enrollment (any session), with its session. null = not active anywhere.
const activeEnrollmentOf = async (studentId, { include = [], transaction } = {}) => {
  const { AcademicSession, Enrollment } = require('../models');
  return Enrollment.findOne({
    where: { student_id: studentId, status: 'active' },
    include: [{ model: AcademicSession, as: 'session', required: true, where: { status: ['upcoming', 'active', 'closing'] } }, ...include],
    order: [[{ model: AcademicSession, as: 'session' }, 'start_date', 'DESC'], ['id', 'DESC']],
    transaction,
  });
};

module.exports = { currentSession, activeEnrollmentOf };
