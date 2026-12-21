const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility  = require('../../../middlewares/loadAbility');
const validate     = require('../../../middlewares/validate');
const ApiError     = require('../../../utils/ApiError');
const v = require('../validators/subjectPapers.validator');
const c = require('../controllers/subjectPapers.controller');

// Mounted at /campuses/:campusId/subject-papers (step 39): Examination → Subject papers.
// Read: the exam office and the viewers (read ExamResults). The paper list of a subject is
// school-wide: the admins (update Subject) or the exam office (update Exam). Who enters the marks
// at the campus: the exam office (update Exam).
const router = Router({ mergeParams: true });
const either = (pairs, rules = []) => [authenticate, loadAbility, ...rules, validate, (req, _res, next) => (
  pairs.some(([a, s]) => req.ability.can(a, s)) ? next() : next(new ApiError(403, 'You do not have permission to do this'))
)];

router.get('/', ...either([['read', 'ExamResults'], ['update', 'Exam']], v.overview), c.overview);
router.put('/appointments', ...either([['update', 'Exam']], v.appointments), c.saveAppointments);
router.put('/:subjectId/levels/:level', ...either([['update', 'Subject'], ['update', 'Exam']], v.papers), c.savePapers);

module.exports = router;
