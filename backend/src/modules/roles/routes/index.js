const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const { getAbilities } = require('../controllers/roles.controller');

const router = Router();

// GET /roles/abilities?campusId=:campusId[&roleId=:roleId]
// Returns serialized CASL ability.rules: without roleId every role the account holds at that
// campus (and its global roles) merged; with roleId that one role only.
// campusId is optional — omit for global roles.
// loadAbility is intentionally NOT used here — the controller calls defineAbilityFor directly.
router.get('/abilities', authenticate, getAbilities);

module.exports = router;
