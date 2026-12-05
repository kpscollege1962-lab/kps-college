const { Router } = require('express');
const { query } = require('express-validator');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility  = require('../../../middlewares/loadAbility');
const validate     = require('../../../middlewares/validate');
const c = require('../controllers/dashboard.controller');

// Mounted at /dashboard: Home of every role (headline numbers + one row of graphs).
const router = Router();
router.get('/office', authenticate, loadAbility, query('campusId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(), validate, c.office);
router.get('/teacher', authenticate, query('campusId').isInt({ min: 1 }).toInt(), validate, c.teacher);
router.get('/student', authenticate, c.student);

module.exports = router;
