const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/finance.validator');
const c = require('../controllers/finance.controller');

// Mounted at /finance: the whole school (every campus). No campus in the URL, so only global
// roles (Super Admin, School Admin) have the permission here.
const router = Router();
router.get('/profit-loss', authenticate, loadAbility, ...v.range, validate, requirePermission('read', 'FinanceReports'), c.schoolProfitLoss);
router.get('/dashboard', authenticate, loadAbility, requirePermission('read', 'FinanceReports'), c.schoolDashboard);

module.exports = router;
