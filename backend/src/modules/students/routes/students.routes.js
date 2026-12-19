const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const { fromRequest, forStudent } = require('../../../middlewares/scopedAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { listRules, idParamRules, createRules, updateRules } = require('../validators/students.validator');
const ctrl = require('../controllers/students.controller');
const { photoUpload } = require('../../../utils/personPhoto');

const router = Router();

router.get('/',
  authenticate, fromRequest,
  listRules, validate,
  requirePermission('read', 'Student'),
  ctrl.list);

router.get('/:studentId',
  authenticate, forStudent,
  idParamRules, validate,
  requirePermission('read', 'Student'),
  ctrl.getOne);

router.post('/',
  authenticate, fromRequest,
  createRules, validate,
  requirePermission('create', 'Student'),
  ctrl.create);

router.patch('/:studentId',
  authenticate, forStudent,
  updateRules, validate,
  requirePermission('update', 'Student'),
  ctrl.update);

// Passport photo (multipart field "photo"; the browser has already made the background white).
router.post('/:studentId/photo',
  authenticate, forStudent,
  idParamRules, validate,
  requirePermission('update', 'Student'),
  photoUpload,
  ctrl.savePhoto);

router.delete('/:studentId/photo',
  authenticate, forStudent,
  idParamRules, validate,
  requirePermission('update', 'Student'),
  ctrl.removePhoto);

router.use('/:studentId/register-entries', require('./registerEntries.routes'));

module.exports = router;
