const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const {
  listRules, idParamRules, createRules, updateRules, searchEligibleRules,
} = require('../validators/staff.validator');
const ctrl = require('../controllers/staff.controller');
const { photoUpload } = require('../../../utils/personPhoto');

const router = Router();

router.get('/',
  authenticate, loadAbility,
  listRules, validate,
  requirePermission('read', 'Staff'),
  ctrl.list);

router.post('/',
  authenticate, loadAbility,
  createRules, validate,
  requirePermission('create', 'Staff'),
  ctrl.create);

// ── Must be before /:staffId to prevent 'eligible' being captured as a param ──
router.get('/eligible',
  authenticate,
  searchEligibleRules, validate, //no need of permission guard, its minimal staff data required for staff search for adding staff to a campus, its not a full staff data read
  ctrl.searchEligible);

router.get('/:staffId',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('read', 'Staff'),
  ctrl.getOne);

router.patch('/:staffId',
  authenticate, loadAbility,
  updateRules, validate,
  requirePermission('update', 'Staff'),
  ctrl.update);

// Passport photo (multipart field "photo"; the browser has already made the background white).
router.post('/:staffId/photo',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('update', 'Staff'),
  photoUpload,
  ctrl.savePhoto);

router.delete('/:staffId/photo',
  authenticate, loadAbility,
  idParamRules, validate,
  requirePermission('update', 'Staff'),
  ctrl.removePhoto);

// ── Mount staffPosting sub-routes ──────────────────────────────────────────────
router.use(require('./staffPosting.routes'));

module.exports = router;
