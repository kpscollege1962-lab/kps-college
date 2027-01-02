const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const upload            = require('../../../middlewares/upload');
const ApiError          = require('../../../utils/ApiError');
const v = require('../validators/courseContent.validator');
const c = require('../controllers/courseContent.controller');
const xv = require('../validators/examExtras.validator');
const x = require('../controllers/examExtras.controller');

// Mounted at /campuses/:campusId/exam-content
// read ExamContent = every subject (office, principal, school admin); write ExamContent = a
// teacher's own subjects (checked in the service); manage = the exam office (approve).
const router = Router({ mergeParams: true });
const anyOf = (pairs) => (req, _res, next) => (pairs.some(([a, s]) => req.ability.can(a, s)) ? next() : next(new ApiError(403, 'You do not have permission to do this')));
const READ = anyOf([['read', 'ExamContent'], ['write', 'ExamContent']]);
const WRITE = anyOf([['manage', 'ExamContent'], ['write', 'ExamContent']]);
const r = (rules = []) => [authenticate, loadAbility, ...rules, validate, READ];
const w = (rules = []) => [authenticate, loadAbility, ...rules, validate, WRITE];
const office = (rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission('manage', 'ExamContent')];

router.get('/subjects', ...r(), c.subjects);

// Paper making (step 38): the exam office opens it to chosen teachers (every exam or one exam)
router.get('/paper-making/access', ...r(), x.myPaperMaking);
router.get('/paper-makers', ...office(), x.makers);
router.post('/paper-makers', ...office(xv.addMakers), x.addMakers);
router.delete('/paper-makers/:makerId', ...office(xv.makerId), x.removeMaker);

router.get('/chapters', ...r(v.chapters), c.chapters);
router.post('/chapters', ...w(v.addChapters), c.addChapters);
router.patch('/chapters/:chapterId', ...w(v.updateChapter), c.updateChapter);
router.delete('/chapters/:chapterId', ...w(v.chapterId), c.deleteChapter);

router.get('/exams/:examId/syllabi', ...r(v.examId), c.syllabi);
router.put('/exams/:examId/papers/:paperId/syllabus', ...w(v.saveSyllabus), c.saveSyllabus);
router.post('/exams/:examId/papers/:paperId/syllabus/review', ...office([...v.reviewSyllabus, ...v.review]), c.reviewSyllabus);

router.get('/questions', ...r(v.questions), c.questions);
router.post('/questions', authenticate, loadAbility, WRITE, upload.single('image'), ...v.question, ...v.createQuestion, validate, c.createQuestion);
router.patch('/questions/:questionId', authenticate, loadAbility, WRITE, upload.single('image'), ...v.question, validate, c.updateQuestion);
router.delete('/questions/:questionId', ...w(v.questionId), c.deleteQuestion);

router.get('/exams/:examId/question-papers', ...r(v.examId), c.questionPapers);
router.post('/exams/:examId/papers/:paperId/question-papers', ...w(v.createQP), c.createQP);
router.get('/question-papers/:qpId', ...r(v.qpId), c.getQP);
router.put('/question-papers/:qpId', ...w(v.saveQP), c.saveQP);
router.post('/question-papers/:qpId/submit', ...w(v.qpId), c.submitQP);
router.post('/question-papers/:qpId/review', ...office([...v.qpId, ...v.review]), c.reviewQP);
router.delete('/question-papers/:qpId', ...w(v.qpId), c.deleteQP);
// Step 74: classes that answer on the question paper itself; printed copies with serial numbers
router.put('/exams/:examId/answer-on-paper', ...office(v.answerOnPaper), c.answerOnPaper);
router.get('/question-papers/:qpId/copies', ...r(v.qpId), c.copies);
router.post('/question-papers/:qpId/copies', ...office(v.makeCopies), c.makeCopies);
router.patch('/question-papers/:qpId/copies', ...office(v.reprintCopies), c.reprintCopies);
router.delete('/question-papers/:qpId/copies', ...office(v.qpId), c.deleteCopies);
router.post('/question-papers/:qpId/suggest', ...w(v.suggest), c.suggest);

module.exports = router;
