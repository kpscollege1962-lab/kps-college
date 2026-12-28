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

// Employee ID (KPS-M-0001 …): the next one of a campus, and IDs for every posting without one
{
  const { query, matchedData } = require('express-validator');
  const ApiResponse = require('../../../utils/ApiResponse');
  const postings = require('../services/staffPosting.service');
  router.get('/next-employee-no',
    authenticate, query('campusId').isInt({ min: 1 }).toInt(), validate, loadAbility,
    requirePermission('create', 'Staff'),
    async (req, res) => res.json(ApiResponse.success('Next Employee ID', { employeeNo: await postings.nextEmployeeNo(matchedData(req).campusId) })));
  router.post('/employee-nos/fill',
    authenticate, query('campusId').isInt({ min: 1 }).toInt(), validate, loadAbility,
    requirePermission('update', 'Staff'),
    async (req, res) => {
      const r = await postings.fillEmployeeNos(matchedData(req, { locations: ['query'] }).campusId);
      res.json(ApiResponse.success(`${r.count} Employee ID(s) given`, r));
    });
}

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
