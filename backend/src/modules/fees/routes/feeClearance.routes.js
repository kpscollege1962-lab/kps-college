const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/feeClearance.validator');
const ctrl = require('../controllers/feeClearance.controller');

const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/fee-clearance: the accounts office closes a student's fee
// account (nothing owed anywhere) before the school leaving certificate.
router.get('/', ...guard('read', 'FeeClearance', v.listRules), ctrl.list);
// the administration's report: students who left and their SLC state (fees, library, certificate)
router.get('/leavers', ...guard('read', 'FeeClearance', v.leaversRules), ctrl.leavers);
router.get('/students/:studentId', ...guard('read', 'FeeClearance', v.studentRules), ctrl.status);
router.post('/students/:studentId/close', ...guard('create', 'FeeClearance', v.closeRules), ctrl.close);
router.post('/:clearanceId/reopen', ...guard('reopen', 'FeeClearance', v.reopenRules), ctrl.reopen);

module.exports = router;
