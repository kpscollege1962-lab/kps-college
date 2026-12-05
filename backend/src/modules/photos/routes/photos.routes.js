const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const { photoUpload } = require('../../../utils/personPhoto');
const { listRules, personRules } = require('../validators/photos.validator');
const c = require('../controllers/photos.controller');

// Mounted at /campuses/:campusId/photos. PersonPhoto: Super Admin, School Admin, Campus Admin.
const router = Router({ mergeParams: true });
const guard = [authenticate, loadAbility];

router.get('/', ...guard, listRules, validate, requirePermission('read', 'PersonPhoto'), c.list);
router.post('/:kind/:id', ...guard, personRules, validate, requirePermission('update', 'PersonPhoto'), photoUpload, c.save);
router.delete('/:kind/:id', ...guard, personRules, validate, requirePermission('update', 'PersonPhoto'), c.remove);

module.exports = router;
