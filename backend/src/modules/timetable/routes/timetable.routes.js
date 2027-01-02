const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const notStudentOnly = require('../../../middlewares/notStudentOnly');
const validate          = require('../../../middlewares/validate');

const {
  campusIdParamRules,
  periodIdParamRules,
  classTimetableQueryRules,
  getTimetableQueryRules,
  copyTimetableRules,
} = require('../validators/timetable.validator');
const { createPeriodRules, batchUpdateTimingsRules, deletePeriodRules, emptyPeriodRules, updateBreakRules } = require('../validators/period.validator');
const { upsertSlotRules, clearSlotRules, swapSlotsRules, setSlotsRules }   = require('../validators/slot.validator');
const tv = require('../validators/temp.validator');
const tempCtrl = require('../controllers/temp.controller');
// ?tempId= (or body tempId): work on a temporary timetable instead of the normal one (step 59)
const board = require('../utils/boardMiddleware');

const timetableCtrl = require('../controllers/timetable.controller');
const periodCtrl    = require('../controllers/period.controller');
const slotCtrl      = require('../controllers/slot.controller');

// mergeParams: true is required so req.params.campusId flows in from the parent campuses router
const router = Router({ mergeParams: true });

// ── Read / query ───────────────────────────────────────────────────────────────

router.get('/',
  authenticate, notStudentOnly, loadAbility,
  campusIdParamRules, getTimetableQueryRules, validate, board,
  timetableCtrl.getCampusTimetable);

router.get('/staff',
  authenticate, notStudentOnly,
  campusIdParamRules, validate,
  timetableCtrl.getTimetableStaff);

router.get('/class',
  authenticate, notStudentOnly, loadAbility,
  classTimetableQueryRules, validate, board,
  timetableCtrl.getClassTimetable);

// ── A new session's timetable from the session before ───────────────────────────
// GET = what would be copied; POST = copy it (classes without lessons only). Promotion does it by itself.
router.get('/copy',
  authenticate, notStudentOnly, loadAbility,
  campusIdParamRules, getTimetableQueryRules, validate,
  requirePermission('manage', 'Timetable'),
  timetableCtrl.copyPreview);

router.post('/copy',
  authenticate, loadAbility,
  campusIdParamRules, copyTimetableRules, validate,
  requirePermission('manage', 'Timetable'),
  timetableCtrl.copyIntoSession);

// ── Temporary timetables (step 59) ─────────────────────────────────────────────
// The list and the editing are for whoever can manage the timetable; /temps/on (the issued one of a
// date) is for every staff reader (banner on the timetable page).
router.get('/temps',
  authenticate, notStudentOnly, loadAbility,
  tv.listTempsRules, validate,
  requirePermission('manage', 'Timetable'),
  tempCtrl.list);

router.get('/temps/on',
  authenticate, notStudentOnly,
  tv.tempOnRules, validate,
  tempCtrl.onDate);

router.post('/temps',
  authenticate, loadAbility,
  tv.createTempRules, validate,
  requirePermission('manage', 'Timetable'),
  tempCtrl.create);

router.get('/temps/:tempId',
  authenticate, notStudentOnly, loadAbility,
  tv.getTempRules, validate,
  tempCtrl.get);

router.patch('/temps/:tempId',
  authenticate, loadAbility,
  tv.updateTempRules, validate,
  requirePermission('manage', 'Timetable'),
  tempCtrl.update);

router.post('/temps/:tempId/issue',
  authenticate, loadAbility,
  tv.getTempRules, validate,
  requirePermission('manage', 'Timetable'),
  tempCtrl.issue);

router.post('/temps/:tempId/withdraw',
  authenticate, loadAbility,
  tv.getTempRules, validate,
  requirePermission('manage', 'Timetable'),
  tempCtrl.withdraw);

router.delete('/temps/:tempId',
  authenticate, loadAbility,
  tv.getTempRules, validate,
  requirePermission('manage', 'Timetable'),
  tempCtrl.remove);

// ── Print settings: header + footer's first line per print, "in force from" date ─
router.put('/print-settings',
  authenticate, loadAbility,
  tv.printSettingsRules, validate,
  requirePermission('manage', 'Timetable'),
  tempCtrl.savePrintSettings);

// ── Period CRUD ────────────────────────────────────────────────────────────────

router.post('/periods',
  authenticate, loadAbility,
  createPeriodRules, validate,
  requirePermission('manage', 'Timetable'), board,
  periodCtrl.createPeriod);

router.patch('/timings/batch',
  authenticate, loadAbility,
  batchUpdateTimingsRules, validate,
  requirePermission('manage', 'Timetable'),
  periodCtrl.batchUpdateTimings);

router.patch('/periods/:periodId/breaks',
  authenticate, loadAbility,
  updateBreakRules, validate,
  requirePermission('manage', 'Timetable'),
  periodCtrl.updateBreaks);

router.delete('/periods/:periodId',
  authenticate, loadAbility,
  deletePeriodRules, validate,
  requirePermission('manage', 'Timetable'),
  periodCtrl.deletePeriod);

// Empty a column: lessons removed, the period, its times and the break sides stay.
router.post('/periods/:periodId/empty',
  authenticate, loadAbility,
  emptyPeriodRules, validate,
  requirePermission('manage', 'Timetable'),
  periodCtrl.emptyPeriod);

// ── Slot CRUD ──────────────────────────────────────────────────────────────────

router.put('/periods/:periodId/classes/:classGroupId/sections/:sectionId/slot',
  authenticate, loadAbility,
  upsertSlotRules, validate,
  requirePermission('manage', 'Timetable'),
  slotCtrl.upsertSlot);

router.delete('/periods/:periodId/classes/:classGroupId/sections/:sectionId/slot',
  authenticate, loadAbility,
  clearSlotRules, validate,
  requirePermission('manage', 'Timetable'),
  slotCtrl.clearSlot);

router.post('/slots/swap',
  authenticate, loadAbility,
  swapSlotsRules, validate,
  requirePermission('manage', 'Timetable'),
  slotCtrl.swapSlots);

// Undo / Reset: several cells set back at once (one transaction, checked on the final state)
router.put('/slots/batch',
  authenticate, loadAbility,
  setSlotsRules, validate,
  requirePermission('manage', 'Timetable'),
  slotCtrl.setSlots);

module.exports = router;
