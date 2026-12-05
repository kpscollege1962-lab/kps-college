const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { listRules, idParamRules, createRules, updateRules } = require('../validators/students.validator');
const ctrl = require('../controllers/students.controller');
const { photoUpload } = require('../../../utils/personPhoto');

const router = Router();

router.get('/',
  authenticate, loadAbility,
  listRules, validate,
  requirePermission('read', 'Student'),
  ctrl.list);

router.get('/:studentId',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('read', 'Student'),
  ctrl.getOne);

router.post('/',
  authenticate, loadAbility,
  createRules, validate,
  requirePermission('create', 'Student'),
  ctrl.create);

router.patch('/:studentId',
  authenticate, loadAbility,
  updateRules, validate,
  requirePermission('update', 'Student'),
  ctrl.update);

// Passport photo (multipart field "photo"; the browser has already made the background white).
router.post('/:studentId/photo',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('update', 'Student'),
  photoUpload,
  ctrl.savePhoto);

router.delete('/:studentId/photo',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('update', 'Student'),
  ctrl.removePhoto);

router.use('/:studentId/register-entries', require('./registerEntries.routes'));

module.exports = router;
