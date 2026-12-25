const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/feeOffice.validator');
const ctrl = require('../controllers/feeOffice.controller');

const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/fee-collection: the counter (find a student, their fee account).
router.get('/students', ...guard('read', 'FeeChallan', v.searchStudentsRules), ctrl.searchStudents);
router.get('/students/:enrollmentId', ...guard('read', 'FeeChallan', v.studentAccountRules), ctrl.studentAccount);
// Brothers / sisters (for family challans); the office (Campus Admin, Super Admin) can join or
// separate them by hand.
router.get('/students/:enrollmentId/siblings', ...guard('read', 'FeeChallan', v.siblingsRules), ctrl.siblings);
// Family challan from the counter: by father (same father CNIC + name) or by guardian (account / phone)
router.post('/students/:enrollmentId/family-challan', ...guard('create', 'FeeChallan', v.familyChallanRules), ctrl.makeFamilyChallan);
router.post('/students/:enrollmentId/family-challan/separate', ...guard('create', 'FeeChallan', v.familyChallanRules), ctrl.leaveFamilyChallan);
router.put('/students/:enrollmentId/family', ...guard('cancel', 'FeeChallan', v.familyCodeRules), ctrl.setFamily);

module.exports = router;
