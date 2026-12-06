const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const upload            = require('../../../middlewares/upload');
const v = require('../validators/exams.validator');
const c = require('../controllers/exams.controller');
const ApiError = require('../../../utils/ApiError');

// Mounted at /campuses/:campusId/exams
// Teachers have read Exam, enter ExamMarks, upload ExamPaperFile: the services narrow them to the
// subjects they teach (timetable) and the form master's own class (results / remarks).
const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];
const any = (rules = []) => [authenticate, loadAbility, ...rules, validate];
// Passes when the ability allows ANY of the [action, subject] pairs (e.g. the principal reads
// award lists that teachers enter).
const either = (pairs, rules = []) => [authenticate, loadAbility, ...rules, validate, (req, _res, next) => (
  pairs.some(([a, s]) => req.ability.can(a, s)) ? next() : next(new ApiError(403, 'You do not have permission to do this'))
)];

router.get('/', ...guard('read', 'Exam', v.list), c.list);
router.post('/', ...guard('create', 'Exam', v.create), c.create);
router.get('/my-award-lists', ...guard('enter', 'ExamMarks'), c.myAwardLists);
router.get('/:examId', ...guard('read', 'Exam', v.examId), c.get);
router.patch('/:examId', ...guard('update', 'Exam', v.update), c.update);
router.post('/:examId/status', ...guard('update', 'Exam', v.status), c.status);
router.delete('/:examId', ...guard('delete', 'Exam', v.examId), c.remove);
router.get('/:examId/completion', ...guard('read', 'Exam', v.examId), c.completion);

// Date sheet
router.post('/:examId/paper-subjects', ...guard('update', 'Exam', v.paperSubject), c.addPaperSubject);
router.put('/:examId/classes/:classGroupId/papers', ...guard('update', 'Exam', v.classPapers), c.saveClassPapers);
router.post('/:examId/copy-papers', ...guard('update', 'Exam', v.copyPapers), c.copyPapers);

// Roll numbers / admit cards
router.get('/:examId/candidates', ...guard('read', 'Exam', v.candidates), c.candidates);
router.post('/:examId/roll-numbers', ...guard('update', 'Exam', v.rollNumbers), c.rollNumbers);
router.put('/:examId/candidates/:enrollmentId/roll-number', ...guard('update', 'Exam', v.setRoll), c.setRoll);

// Award lists (marks)
router.get('/:examId/award-lists', ...either([['read', 'ExamMarks'], ['enter', 'ExamMarks']], v.examId), c.progress);
router.get('/:examId/papers/:paperId/award-list', ...either([['read', 'ExamMarks'], ['enter', 'ExamMarks']], v.awardList), c.awardList);
router.put('/:examId/papers/:paperId/award-list', ...guard('enter', 'ExamMarks', v.saveAwardList), c.saveAwardList);
router.post('/:examId/papers/:paperId/award-list/unlock', ...guard('unlock', 'ExamMarks', v.unlock), c.unlock);

// Results (office, or the form master of the class: checked in the service)
router.get('/:examId/results', ...any(v.results), c.results);
router.put('/:examId/remarks', ...any(v.remarks), c.remarks);
router.get('/:examId/analysis', ...guard('read', 'ExamResults', v.analysis), c.analysis);
router.get('/:examId/gazette', ...guard('read', 'ExamResults', v.examId), c.gazette);
// Checked answer sheets in the award list (the subject teacher or the exam office)
router.post('/:examId/papers/:paperId/answer-sheets/:enrollmentId', authenticate, loadAbility, requirePermission('enter', 'ExamMarks'),
  upload.single('file'), ...v.answerSheet, validate, c.uploadAnswerSheet);
router.delete('/:examId/papers/:paperId/answer-sheets/:enrollmentId', ...guard('enter', 'ExamMarks', v.answerSheet), c.removeAnswerSheet);
router.get('/:examId/absentees', ...guard('read', 'ExamResults', v.absentees), c.absentees);

// Papers (files)
router.get('/:examId/files', ...either([['read', 'ExamPaperFile'], ['upload', 'ExamPaperFile']], v.files), c.files);
router.post('/:examId/papers/:paperId/files', authenticate, loadAbility, requirePermission('upload', 'ExamPaperFile'),
  upload.single('file'), ...v.upload, validate, c.upload);
router.patch('/:examId/files/:fileId', ...guard('update', 'ExamPaperFile', v.updateFile), c.updateFile);
router.delete('/:examId/files/:fileId', ...guard('upload', 'ExamPaperFile', v.fileId), c.deleteFile);

module.exports = router;
