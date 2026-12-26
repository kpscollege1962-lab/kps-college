const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const notStudentOnly = require('../../../middlewares/notStudentOnly');
const loadAbility = require('../../../middlewares/loadAbility');
// ?tempId= : preview / print a temporary timetable (step 59)
const board = require('../utils/boardMiddleware');
const validate      = require('../../../middlewares/validate');
const { campusIdParamRules, getTimetableQueryRules } = require('../validators/timetable.validator');
const ctrl = require('../controllers/timetablePreview.controller');

// mergeParams: true is required so req.params.campusId flows in from the parent campuses router
const router = Router({ mergeParams: true });

router.get('/class',
  authenticate, notStudentOnly, loadAbility,
  campusIdParamRules, getTimetableQueryRules, validate, board,
  ctrl.getClassWisePreview);

router.get('/staff',
  authenticate, notStudentOnly, loadAbility,
  campusIdParamRules, getTimetableQueryRules, validate, board,
  ctrl.getStaffWisePreview);

router.get('/subject',
  authenticate, notStudentOnly, loadAbility,
  campusIdParamRules, getTimetableQueryRules, validate, board,
  ctrl.getSubjectWisePreview);

module.exports = router;
