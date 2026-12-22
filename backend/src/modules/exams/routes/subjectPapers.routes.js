const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility  = require('../../../middlewares/loadAbility');
const validate     = require('../../../middlewares/validate');
const ApiError     = require('../../../utils/ApiError');
const v = require('../validators/subjectPapers.validator');
const c = require('../controllers/subjectPapers.controller');

// Mounted at /campuses/:campusId/subject-papers. The Subject papers page was removed (Dec 2026):
// papers and who enters their marks are set on the date sheet. Left here: a new exam-only subject
// typed on the date sheet (the exam office, update Exam).
const router = Router({ mergeParams: true });
const either = (pairs, rules = []) => [authenticate, loadAbility, ...rules, validate, (req, _res, next) => (
  pairs.some(([a, s]) => req.ability.can(a, s)) ? next() : next(new ApiError(403, 'You do not have permission to do this'))
)];

router.post('/exam-subjects', ...either([['update', 'Exam']], v.examSubject), c.addExamSubject);

module.exports = router;
