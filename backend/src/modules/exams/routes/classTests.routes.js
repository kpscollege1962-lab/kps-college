const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility  = require('../../../middlewares/loadAbility');
const validate     = require('../../../middlewares/validate');
const ApiError     = require('../../../utils/ApiError');
const v = require('../validators/examExtras.validator');
const c = require('../controllers/examExtras.controller');

// Mounted at /campuses/:campusId/class-tests (step 38): class tests and quizzes. Teachers
// (schedule ClassTest) for the classes + subjects they teach; the exam office (manage) any;
// viewers (read) see all. Narrowed in the service.
const router = Router({ mergeParams: true });
const anyOf = (pairs) => (req, _res, next) => (pairs.some(([a, s]) => req.ability.can(a, s)) ? next() : next(new ApiError(403, 'You do not have permission to do this')));
const READ = anyOf([['read', 'ClassTest'], ['schedule', 'ClassTest']]);
const WRITE = anyOf([['manage', 'ClassTest'], ['schedule', 'ClassTest']]);
const r = (rules = []) => [authenticate, loadAbility, ...rules, validate, READ];
const w = (rules = []) => [authenticate, loadAbility, ...rules, validate, WRITE];

router.get('/options', ...r(), c.testOptions);
router.get('/', ...r(v.testsList), c.tests);
router.post('/', ...w(v.createTest), c.createTest);
router.patch('/:testId', ...w(v.updateTest), c.updateTest);
router.post('/:testId/cancel', ...w(v.cancelTest), c.cancelTest);
router.delete('/:testId', ...w(v.testId), c.deleteTest);
router.get('/:testId/marks', ...r(v.testId), c.testMarks);
router.put('/:testId/marks', ...w(v.testMarks), c.saveTestMarks);

module.exports = router;
