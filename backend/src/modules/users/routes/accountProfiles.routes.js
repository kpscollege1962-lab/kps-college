const { Router } = require('express');
const { query, body, param } = require('express-validator');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const c = require('../controllers/accountProfiles.controller');
const { photoUpload } = require('../../../utils/personPhoto');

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
// manage User (Super Admin; School Admin too, but never on admin accounts: checked in the
// service): username, password reset, roles, photo, new accounts.
const superOnly = (...rules) => [authenticate, loadAbility, ...rules, validate, requirePermission('manage', 'User')];
const userParam = param('userId').isInt({ min: 1 }).toInt();
router.get('/role-options', ...superOnly(), c.roleOptions);
router.patch('/:userId/username', ...superOnly(userParam, body('username').isString().trim().isLength({ min: 3, max: 50 }).withMessage('Username: 3 to 50 characters')), c.setUsername);
router.post('/:userId/password', ...superOnly(userParam, body('mode').isIn(['set', 'dob']),
  body('password').optional({ values: 'falsy' }).isString().isLength({ min: 8, max: 100 }).withMessage('The password needs at least 8 characters')), c.resetPassword);
// campusId = one campus, or allCampuses: true = the same role at every campus.
router.post('/:userId/roles', ...superOnly(userParam, body('role').isString().isLength({ max: 30 }),
  body('campusId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('allCampuses').optional().isBoolean().toBoolean()), c.addRole);
// School Admin role (no campus): Super Admin only (checked in the service)
router.delete('/:userId/global-roles/:assignmentId', ...superOnly(userParam, param('assignmentId').isInt({ min: 1 }).toInt()), c.removeGlobalRole);
// New office account: name, username, password, role (School Admin: Super Admin only) + campus
router.post('/', ...superOnly(
  body('fullName').isString().trim().isLength({ min: 2, max: 120 }).withMessage('Full name: 2 to 120 characters'),
  body('gender').optional({ values: 'falsy' }).isIn(['male', 'female']),
  body('username').isString().trim().isLength({ min: 3, max: 50 }).withMessage('Username: 3 to 50 characters')
    .matches(/^[A-Za-z0-9._@-]+$/).withMessage('Username: letters, numbers and . _ - @ only (no spaces)'),
  body('password').isString().isLength({ min: 8, max: 100 }).withMessage('The password needs at least 8 characters'),
  body('email').optional({ values: 'falsy' }).isEmail().withMessage('Email is not valid').isLength({ max: 150 }),
  body('phone').optional({ values: 'falsy' }).isString().trim().isLength({ max: 20 }),
  body('role').isString().isLength({ min: 1, max: 30 }).withMessage('Choose a role'),
  body('campusId').optional({ values: 'null' }).isInt({ min: 1 }).toInt(),
  body('allCampuses').optional().isBoolean().toBoolean()), c.create);
router.delete('/:userId/roles/:assignmentId', ...superOnly(userParam, param('assignmentId').isInt({ min: 1 }).toInt()), c.removeRole);
// Photo of the account (a staff member / student behind it gets it on their own record too).
router.post('/:userId/photo', ...superOnly(userParam), photoUpload, c.savePhoto);
router.delete('/:userId/photo', ...superOnly(userParam), c.removePhoto);
router.patch('/:userId/active',
  authenticate, loadAbility,
  param('userId').isInt({ min: 1 }).toInt(), body('isActive').isBoolean().toBoolean(),
  validate, requirePermission('manage', 'User'), c.setActive);

// Mounted at /campuses/:campusId/users: Campus Admin reads the accounts of their campus.
const campusRouter = Router({ mergeParams: true });
campusRouter.get('/',
  authenticate, loadAbility,
  query('search').optional({ values: 'falsy' }).isString().isLength({ max: 60 }),
  query('role').optional({ values: 'falsy' }).isString().isLength({ max: 30 }),
  query('status').optional({ values: 'falsy' }).isIn(['active', 'inactive']),
  validate, requirePermission('read', 'User'), c.listCampus);

// Campus Admin (manage User at the campus): the same account tools for the campus's own accounts;
// the service refuses admin accounts, accounts at another campus and the Campus Admin role.
const campusManage = (...rules) => [authenticate, loadAbility, ...rules, validate, requirePermission('manage', 'User')];
campusRouter.get('/role-options', ...campusManage(), c.roleOptions);
campusRouter.post('/', ...campusManage(
  body('fullName').isString().trim().isLength({ min: 2, max: 120 }).withMessage('Full name: 2 to 120 characters'),
  body('gender').optional({ values: 'falsy' }).isIn(['male', 'female']),
  body('username').isString().trim().isLength({ min: 3, max: 50 }).withMessage('Username: 3 to 50 characters')
    .matches(/^[A-Za-z0-9._@-]+$/).withMessage('Username: letters, numbers and . _ - @ only (no spaces)'),
  body('password').isString().isLength({ min: 8, max: 100 }).withMessage('The password needs at least 8 characters'),
  body('email').optional({ values: 'falsy' }).isEmail().withMessage('Email is not valid').isLength({ max: 150 }),
  body('phone').optional({ values: 'falsy' }).isString().trim().isLength({ max: 20 }),
  body('role').isString().isLength({ min: 1, max: 30 }).withMessage('Choose a role'),
  body('campusId').optional({ values: 'null' }).isInt({ min: 1 }).toInt()), c.create);
campusRouter.patch('/:userId/username', ...campusManage(userParam, body('username').isString().trim().isLength({ min: 3, max: 50 }).withMessage('Username: 3 to 50 characters')), c.setUsername);
campusRouter.post('/:userId/password', ...campusManage(userParam, body('mode').isIn(['set', 'dob']),
  body('password').optional({ values: 'falsy' }).isString().isLength({ min: 8, max: 100 }).withMessage('The password needs at least 8 characters')), c.resetPassword);
campusRouter.post('/:userId/roles', ...campusManage(userParam, body('role').isString().isLength({ max: 30 }),
  body('campusId').optional({ values: 'null' }).isInt({ min: 1 }).toInt()), c.addRole);
campusRouter.delete('/:userId/roles/:assignmentId', ...campusManage(userParam, param('assignmentId').isInt({ min: 1 }).toInt()), c.removeRole);
campusRouter.post('/:userId/photo', ...campusManage(userParam), photoUpload, c.savePhoto);
campusRouter.delete('/:userId/photo', ...campusManage(userParam), c.removePhoto);
campusRouter.patch('/:userId/active', ...campusManage(userParam, body('isActive').isBoolean().toBoolean()), c.setActive);

module.exports = router;
module.exports.campusRouter = campusRouter;
