const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { listRules, idParamRules, createRules, updateRules } = require('../validators/campuses.validator');
const { brandingUpload, checkField } = require('../middlewares/brandingUpload');
const ctrl = require('../controllers/campuses.controller');

const router = Router();

router.get('/',
  authenticate,
  listRules, validate,
  ctrl.list);

router.get('/:id',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('read', 'Campus'),
  ctrl.getOne);

router.post('/',
  authenticate, loadAbility,
  createRules, validate,
  requirePermission('create', 'Campus'),
  ctrl.create);

router.patch('/:id',
  authenticate, loadAbility,
  updateRules, validate,
  requirePermission('update', 'Campus'),
  ctrl.update);

// ── Branding images (title banners + watermark) ────────────────────────────────

router.post('/:id/branding/:field',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('update', 'Campus'),
  brandingUpload,            // [checkField, multer] – field name in form-data: "file"
  ctrl.uploadBranding);

router.delete('/:id/branding/:field',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('update', 'Campus'),
  checkField,
  ctrl.removeBranding);

// ── Nested campus resources ────────────────────────────────────────────────────

router.use('/:campusId/settings',   require('../../campus-settings/routes'));
router.use('/:campusId/timetable/preview', require('../../timetable/routes/timetablePreview.routes'));
router.use('/:campusId/timetable',  require('../../timetable/routes/timetable.routes'));
router.use('/:campusId/classes',    require('../../classes/routes/classes.routes'));
router.use('/:campusId/class-teacher-assignments', require('../../class-teacher-assignments/routes/classTeacherAssignments.routes'));
router.use('/:campusId/attendance/reports', require('../../attendance/routes/attendanceReports.routes'));
router.use('/:campusId/attendance',         require('../../attendance/routes/attendance.routes'));

router.use('/:campusId/fee-heads',      require('../../fees/routes/feeHeads.routes'));
router.use('/:campusId/fee-structures', require('../../fees/routes/feeStructures.routes'));
router.use('/:campusId/fee-challans', require('../../fees/routes/feeChallans.routes'));
router.use('/:campusId/fee-class-setup', require('../../fees/routes/classFeeAssignment.routes'));
// Student portal: notices / alerts and students' requests (leave, complaints, documents)
router.use('/:campusId/notices', require('../../requests/routes/requests.routes').noticesRouter);
router.use('/:campusId/announcements', require('../../requests/routes/requests.routes').announcementsRouter);
router.use('/:campusId/student-requests', require('../../requests/routes/requests.routes').requestsRouter);
// Library: catalogue, copies, issue / return, fines, summary (Librarian, Campus Admin)
router.use('/:campusId/library', require('../../library/routes/library.routes'));
router.use('/:campusId/fee-settings',    require('../../fees/routes/feeSettings.routes'));
router.use('/:campusId/fee-concessions', require('../../fees/routes/feeConcessions.routes'));
router.use('/:campusId/fee-collection',  require('../../fees/routes/feeCollection.routes'));
router.use('/:campusId/fee-reports',     require('../../fees/routes/feeReports.routes'));
router.use('/:campusId/users', require('../../users/routes/accountProfiles.routes').campusRouter);
router.use('/:campusId/fee-opening-balances', require('../../fees/routes/openingBalances.routes'));
router.use('/:campusId/student-fees', require('../../fees/routes/studentFees.routes'));
router.use('/:campusId/fee-clearance', require('../../fees/routes/feeClearance.routes'));
router.use('/:campusId/discipline', require('../../discipline/routes/discipline.routes').router);
router.use('/:campusId/finance',         require('../../finance/routes/finance.routes'));
router.use('/:campusId/exams',           require('../../exams/routes/exams.routes'));
router.use('/:campusId/exam-content',    require('../../exams/routes/courseContent.routes'));
router.use('/:campusId/exam-rooms',      require('../../exams/routes/examRooms.routes'));
router.use('/:campusId/class-tests',     require('../../exams/routes/classTests.routes'));
router.use('/:campusId/subject-papers',  require('../../exams/routes/subjectPapers.routes'));
router.use('/:campusId/lecture',         require('../../lecture/routes/lecture.routes'));
router.use('/:campusId/photos',          require('../../photos/routes/photos.routes'));
router.use('/:campusId/signatures',      require('../../signatures/routes/signatures.routes').campusRouter);
router.use('/:campusId/cards',           require('../../cards/routes/cards.routes'));
router.use('/:campusId/entry-tests',     require('../../entry-tests/routes/entryTests.routes'));

router.use('/:campusId/homework', require('../../homework/routes/homework.routes'));
router.use('/:campusId/rota',     require('../../rota/routes/rota.routes'));
router.use('/:campusId/promotion', require('../../promotion/routes/promotion.routes'));
router.use('/:campusId/print-branding', require('../../campus-branding/routes/campusBranding.routes'))

module.exports = router;