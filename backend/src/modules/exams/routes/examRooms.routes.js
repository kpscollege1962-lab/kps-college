const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/examExtras.validator');
const c = require('../controllers/examExtras.controller');

// Mounted at /campuses/:campusId/exam-rooms (step 38): examination rooms for the sitting plan.
const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

router.get('/', ...guard('read', 'Exam'), c.rooms);
router.post('/', ...guard('update', 'Exam', v.room), c.addRoom);
router.patch('/:roomId', ...guard('update', 'Exam', [...v.roomId, ...v.room]), c.updateRoom);
router.delete('/:roomId', ...guard('update', 'Exam', v.roomId), c.removeRoom);

module.exports = router;
