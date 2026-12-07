const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const v = require('../validators/schoolExams.validator');
const c = require('../controllers/schoolExams.controller');

// Mounted at /school-exams: one examination for both campuses (Super Admin, School Admin).
const router = Router();
const guard = (action, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, 'SchoolExam')];

router.get('/', ...guard('read', v.list), c.list);
router.post('/', ...guard('manage', v.create), c.create);
router.patch('/:id', ...guard('manage', v.update), c.update);
router.post('/:id/status', ...guard('manage', v.status), c.status);
router.delete('/:id', ...guard('manage', v.id), c.unlink);
router.get('/:id/levels', ...guard('read', v.id), c.levels);
router.put('/:id/levels/:level/papers', ...guard('manage', v.papers), c.savePapers);
router.get('/:id/candidates', ...guard('read', v.id), c.candidates);
router.post('/:id/roll-numbers', ...guard('manage', v.rollNumbers), c.rollNumbers);
router.get('/:id/levels/:level/results', ...guard('read', v.level), c.results);
router.get('/:id/gazette', ...guard('read', v.id), c.gazette);

module.exports = router;
