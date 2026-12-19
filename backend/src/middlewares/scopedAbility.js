const { defineAbilityFor } = require('../casl/ability.factory');
const { Enrollment, AcademicSession } = require('../models');

// Abilities for routes with no campus in the URL (students, enrollments). Campus roles (Campus
// Admin, Principal …) get their rights only for the campus the record belongs to:
//   fromRequest   lists / new records: ?campusId= or the body's campusId
//   forStudent    /students/:studentId…: the student's campus (active enrollment of the active
//                 session, else the latest one), NEVER a campus sent by the browser, so another
//                 campus's student is refused (403)
//   forEnrollment /enrollments/:enrollmentId: that enrollment's campus
// Global accounts (Super Admin, School Admin) keep their rights everywhere.
const toInt = (v) => (v ? parseInt(v, 10) || null : null);

const build = (resolve) => async (req, res, next) => {
  try {
    req.ability = await defineAbilityFor(req.user, await resolve(req));
    next();
  } catch (err) {
    next(err);
  }
};

const studentCampus = async (studentId) => {
  if (!studentId) return null;
  const session = await AcademicSession.findOne({ where: { status: 'active' }, attributes: ['id'] });
  const current = session && await Enrollment.findOne({ where: { student_id: studentId, session_id: session.id, status: 'active' }, attributes: ['campus_id'] });
  if (current) return current.campus_id;
  const latest = await Enrollment.findOne({ where: { student_id: studentId }, attributes: ['campus_id'], order: [['id', 'DESC']] });
  return latest?.campus_id ?? null;
};

module.exports = {
  fromRequest: build((req) => toInt(req.params.campusId ?? req.query.campusId ?? req.body?.campusId)),
  forStudent: build((req) => studentCampus(toInt(req.params.studentId))),
  forEnrollment: build(async (req) => {
    const e = await Enrollment.findByPk(toInt(req.params.enrollmentId), { attributes: ['campus_id'] });
    return e?.campus_id ?? null;
  }),
  studentCampus,
};
