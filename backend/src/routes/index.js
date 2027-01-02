const { Router } = require('express');

const router = Router();

// ── Module routers ─────────────────────────────────────────────────────────────
// Each module exposes its own sub-router via routes/index.js.
// Add new modules here as the project grows.

router.use('/auth',     require('../modules/auth/routes'));
router.use('/roles',    require('../modules/roles/routes'));
router.use('/campuses',        require('../modules/campuses/routes'));
router.use('/school-settings', require('../modules/school-settings/routes'));
router.use('/academic-sessions', require('../modules/academic-sessions/routes'));
router.use('/discipline/students', require('../modules/discipline/routes/discipline.routes').studentRouter);
router.use('/students',    require('../modules/students/routes/students.routes'));
router.use('/enrollments', require('../modules/enrollments/routes/enrollments.routes'));
router.use('/staff',       require('../modules/staff/routes/staff.routes'));
router.use('/subjects',    require('../modules/subjects/routes/subjects.routes'));
router.use('/me',          require('../modules/me/routes'));
router.use('/finance',     require('../modules/finance/routes/schoolFinance.routes'));
router.use('/school-exams', require('../modules/exams/routes/schoolExams.routes'));
router.use('/signatures/me', require('../modules/signatures/routes/signatures.routes').meRouter);
router.use('/signatures/users', require('../modules/signatures/routes/signatures.routes').usersRouter);
router.use('/homework-quotes', require('../modules/homework/routes/sheetQuote.routes'));
router.use('/teacher', require('../modules/teacher/routes'));
router.use('/dashboard',   require('../modules/dashboard/routes/dashboard.routes'));
router.use('/users',       require('../modules/users/routes/accountProfiles.routes'));
router.use('/activity',    require('../modules/activity/routes/activity.routes'));
router.use('/messages',    require('../modules/messages/routes/messages.routes'));
router.use('/erase',       require('../modules/erase/routes/erase.routes'));
router.use('/report-looks', require('../modules/report-looks/report-looks.routes'));
router.use('/website',     require('../modules/website/routes/website.routes'));
// the school's public website (no sign-in)
router.use('/public/website', require('../modules/website/routes/public.routes'));
// QR check of a card / certificate number (no sign-in)
{
  const validate = require('../middlewares/validate');
  const cv = require('../modules/cards/validators/cards.validator');
  const cc = require('../modules/cards/controllers/cards.controller');
  router.get('/public/cards/:code', ...cv.code, validate, cc.verify);
}
module.exports = router;
