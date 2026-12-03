const { Router } = require('express');
const { query, body, param } = require('express-validator');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const c = require('../controllers/accountProfiles.controller');

// Mounted at /users: Profile → Users' profile. No campus in the URL: global roles only
// (School Admin reads, Super Admin also switches accounts on / off).
const router = Router();
router.get('/',
  authenticate, loadAbility,
  query('search').optional({ values: 'falsy' }).isString().isLength({ max: 60 }),
  query('role').optional({ values: 'falsy' }).isString().isLength({ max: 30 }),
  query('campusId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  query('status').optional({ values: 'falsy' }).isIn(['active', 'inactive']),
  validate, requirePermission('read', 'User'), c.list);
router.patch('/:userId/active',
  authenticate, loadAbility,
  param('userId').isInt({ min: 1 }).toInt(), body('isActive').isBoolean().toBoolean(),
  validate, requirePermission('manage', 'User'), c.setActive);

module.exports = router;
