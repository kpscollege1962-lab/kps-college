const { Router } = require('express');
const { query, param, matchedData } = require('express-validator');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const ApiResponse = require('../../../utils/ApiResponse');
const svc = require('../services/activity.service');

// /activity: the activity log (read ActivityLog = Super Admin, School Admin)
const router = Router();
const guard = (rules) => [authenticate, loadAbility, ...rules, validate, requirePermission('read', 'ActivityLog')];
const optDate = (f) => query(f).optional({ values: 'falsy' }).isISO8601().withMessage('A date');

router.get('/', ...guard([
  optDate('from'), optDate('to'),
  query('q').optional().isString().isLength({ max: 80 }),
  query('module').optional({ values: 'falsy' }).isString().isLength({ max: 60 }),
  query('role').optional({ values: 'falsy' }).isString().isLength({ max: 60 }),
  query('kind').optional({ values: 'falsy' }).isIn(['signin', 'add', 'change', 'delete']),
  query('failed').optional().isBoolean().toBoolean(),
  query('campusId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('userId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('page').optional().isInt({ min: 1, max: 100000 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 500 }).toInt(),
]), async (req, res) => res.json(ApiResponse.success('Activity log', await svc.listActivity(matchedData(req)))));

router.get('/:id', ...guard([param('id').isInt({ min: 1 }).toInt()]),
  async (req, res) => res.json(ApiResponse.success('Activity', await svc.getActivity(matchedData(req)))));

module.exports = router;
