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

// The sessions a list should cover for a chosen session: while two sessions are ACTIVE together
// (a class held back at promotion) a teacher's work of both is running, so an active session
// means every active one (each class / homework row still carries its own session). A chosen
// session that is not active (completed, upcoming) = that session alone. No session = every active one.
const sessionIdsFor = async (sessionId, { transaction } = {}) => {
  const { AcademicSession } = require('../models');
  const actives = (await AcademicSession.findAll({ where: { status: ['active', 'closing'] }, attributes: ['id'], transaction })).map((s) => s.id);
  if (!sessionId) return actives;
  return actives.includes(Number(sessionId)) ? actives : [Number(sessionId)];
};

// The session a class belongs to (a class is made per session). null = no such class.
const sessionOfClass = async (classGroupId, { transaction } = {}) => {
  const { ClassGroup } = require('../models');
  const g = await ClassGroup.findByPk(classGroupId, { attributes: ['id', 'session_id'], transaction });
  return g?.session_id ?? null;
};

module.exports = { currentSession, activeEnrollmentOf, sessionIdsFor, sessionOfClass };
