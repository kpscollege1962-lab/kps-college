const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const { fromRequest, forEnrollment } = require('../../../middlewares/scopedAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { listRules, idParamRules, createRules, deleteRules, eligibleStudentsRules, statusRules, classRules } = require('../validators/enrollments.validator');
const ctrl = require('../controllers/enrollments.controller');

const router = Router();

router.get('/',
  authenticate, fromRequest,
  listRules, validate,
  requirePermission('read', 'Enrollment'),
  ctrl.list);

router.get('/eligible-students',
  authenticate, fromRequest,
  eligibleStudentsRules, validate,
  requirePermission('create', 'Enrollment'),
  ctrl.searchEligibleStudents);

router.get('/:enrollmentId',
  authenticate, forEnrollment,
  idParamRules, validate,
  requirePermission('read', 'Enrollment'),
  ctrl.getOne);

router.post('/',
  authenticate, fromRequest,
  createRules, validate,
  requirePermission('create', 'Enrollment'),
  ctrl.create);

// what is tied to the enrollment (delete only when nothing; open fees / books out shown on leaving)
router.get('/:enrollmentId/records',
  authenticate, forEnrollment,
  idParamRules, validate,
  requirePermission('read', 'Enrollment'),
  ctrl.records);

// Left school (withdrawn) / Transferred / back to Active: nothing is deleted
router.patch('/:enrollmentId/status',
  authenticate, forEnrollment,
  statusRules, validate,
  requirePermission('update', 'Enrollment'),
  ctrl.setStatus);

// move to another class / section of the same campus + session
router.patch('/:enrollmentId/class',
  authenticate, forEnrollment,
  classRules, validate,
  requirePermission('update', 'Enrollment'),
  ctrl.changeClass);

// only a wrong entry with nothing tied to it (409 otherwise)
router.delete('/:enrollmentId',
  authenticate, forEnrollment,
  deleteRules, validate,
  requirePermission('delete', 'Enrollment'),
  ctrl.delete);

module.exports = router;
