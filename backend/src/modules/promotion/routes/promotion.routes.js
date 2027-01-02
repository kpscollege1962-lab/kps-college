const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const validate = require('../../../middlewares/validate');
const requirePermission = require('../../../middlewares/requirePermission');
const { previewRules, promoteRules, undoRules, moveUpRules, moveRuleRules } = require('../validators/promotion.validator');
const ctrl = require('../controllers/promotion.controller');

// Mounted at /campuses/:campusId/promotion (step 60). Promote / move up: manage Promotion (Super
// Admin, School Admin); see the list: read Promotion (also Campus Admin, Principal).
const router = Router({ mergeParams: true });

router.get('/', authenticate, loadAbility, previewRules, validate, requirePermission('read', 'Promotion'), ctrl.preview);
router.post('/', authenticate, loadAbility, promoteRules, validate, requirePermission('manage', 'Promotion'), ctrl.promote);
router.post('/undo', authenticate, loadAbility, undoRules, validate, requirePermission('manage', 'Promotion'), ctrl.undo);
router.put('/move-rule', authenticate, loadAbility, moveRuleRules, validate, requirePermission('manage', 'Promotion'), ctrl.saveMoveRule);
router.patch('/:promotionId', authenticate, loadAbility, moveUpRules, validate, requirePermission('manage', 'Promotion'), ctrl.moveUp);

module.exports = router;
