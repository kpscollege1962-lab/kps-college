const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const { dateRules, saveRules } = require('../validators/sheetQuote.validator');
const ctrl = require('../controllers/sheetQuote.controller');

// The quote of the day on the assignment sheets (both campuses).
const router = Router();

// Any signed-in user (every proforma prints it).
router.get('/:date', authenticate, dateRules, validate, ctrl.get);

// The office: whoever may change assignments (School Admin, Campus Admin, Super Admin).
router.put('/:date',
  authenticate, loadAbility,
  saveRules, validate,
  requirePermission('update', 'HomeworkOverview'),
  ctrl.save);

module.exports = router;
