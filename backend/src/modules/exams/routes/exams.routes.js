const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const upload            = require('../../../middlewares/upload');
const v = require('../validators/exams.validator');
const c = require('../controllers/exams.controller');
const xv = require('../validators/examExtras.validator');
const x = require('../controllers/examExtras.controller');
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
// Progress reports (step 38): the office any class / student; a form master their own section
router.get('/progress', ...either([['read', 'ExamResults'], ['enter', 'ExamMarks']], xv.progress), x.sectionProgress);
router.get('/progress/students/:enrollmentId', ...either([['read', 'ExamResults'], ['enter', 'ExamMarks']], xv.studentProgress), x.studentProgress);
router.get('/:examId', ...guard('read', 'Exam', v.examId), c.get);
router.patch('/:examId', ...guard('update', 'Exam', v.update), c.update);
router.post('/:examId/status', ...guard('update', 'Exam', v.status), c.status);
router.delete('/:examId', ...guard('delete', 'Exam', v.examId), c.remove);
router.get('/:examId/completion', ...guard('read', 'Exam', v.examId), c.completion);

// Date sheet
router.put('/:examId/classes/:classGroupId/papers', ...guard('update', 'Exam', v.classPapers), c.saveClassPapers);
router.post('/:examId/papers/:paperId/postpone', ...guard('update', 'Exam', v.postponePaper), c.postponePaper);
router.post('/:examId/copy-papers', ...guard('update', 'Exam', v.copyPapers), c.copyPapers);

// Roll numbers / admit cards
router.get('/:examId/candidates', ...guard('read', 'Exam', v.candidates), c.candidates);
router.post('/:examId/roll-numbers', ...guard('update', 'Exam', v.rollNumbers), c.rollNumbers);
router.put('/:examId/candidates/:enrollmentId/roll-number', ...guard('update', 'Exam', v.setRoll), c.setRoll);

// Award lists (marks)
router.get('/:examId/award-lists', ...either([['read', 'ExamMarks'], ['enter', 'ExamMarks']], v.examId), c.progress);
router.get('/:examId/papers/:paperId/award-list', ...either([['read', 'ExamMarks'], ['enter', 'ExamMarks']], v.awardList), c.awardList);
router.put('/:examId/papers/:paperId/award-list', ...guard('enter', 'ExamMarks', v.saveAwardList), c.saveAwardList);
// weightage of a paper: marks for attendance / class performance (the office or the paper's teacher, step 65)
router.put('/:examId/papers/:paperId/weightage', ...guard('enter', 'ExamMarks', v.weightage), c.weightage);
router.post('/:examId/papers/:paperId/award-list/unlock', ...guard('unlock', 'ExamMarks', v.unlock), c.unlock);

// Results (office, or the form master of the class: checked in the service)
router.get('/:examId/results', ...any(v.results), c.results);
router.put('/:examId/remarks', ...any(v.remarks), c.remarks);
// Evaluation: the office every class; a teacher their own papers + sections (checked in the service)
router.get('/:examId/analysis', ...either([['read', 'ExamResults'], ['enter', 'ExamMarks']], v.analysis), c.analysis);
router.get('/:examId/gazette', ...guard('read', 'ExamResults', v.gazette), c.gazette);
// Checked answer sheets in the award list (the subject teacher or the exam office)
router.post('/:examId/papers/:paperId/answer-sheets/:enrollmentId', authenticate, loadAbility, requirePermission('enter', 'ExamMarks'),
  upload.single('file'), ...v.paperSerial, validate, c.uploadAnswerSheet);
// Serial number of a question paper answered on the paper (step 74), picked on the award list
router.put('/:examId/papers/:paperId/answer-sheets/:enrollmentId/serial', ...guard('enter', 'ExamMarks', v.paperSerial), c.setPaperSerial);
router.delete('/:examId/papers/:paperId/answer-sheets/:enrollmentId', ...guard('enter', 'ExamMarks', v.answerSheet), c.removeAnswerSheet);
// Extra (continuation) sheets tied to a student's answer sheet (step 38)
router.post('/:examId/papers/:paperId/answer-sheets/:enrollmentId/extra', authenticate, loadAbility, requirePermission('enter', 'ExamMarks'),
  upload.single('file'), ...v.answerSheet, validate, c.uploadExtraSheet);
router.delete('/:examId/papers/:paperId/answer-sheets/:enrollmentId/extra/:index', ...guard('enter', 'ExamMarks', v.extraSheet), c.removeExtraSheet);
router.get('/:examId/absentees', ...guard('read', 'ExamResults', v.absentees), c.absentees);

// Step 38: classes / sections / students left out of the exam
router.get('/:examId/exclusions', ...guard('read', 'Exam', xv.examId), x.exclusions);
router.post('/:examId/exclusions', ...guard('update', 'Exam', xv.addExclusion), x.addExclusion);
router.delete('/:examId/exclusions/:exclusionId', ...guard('update', 'Exam', xv.exclusionId), x.removeExclusion);
// Step 38: exam fines (collected into the cash book)
router.get('/:examId/fines', ...guard('read', 'ExamFine', xv.fines), x.fines);
router.post('/:examId/fines', ...guard('create', 'ExamFine', xv.addFines), x.addFines);
router.post('/:examId/fines/absentees', ...guard('create', 'ExamFine', xv.fineAbsentees), x.fineAbsentees);
router.post('/:examId/fines/:fineId/collect', ...guard('collect', 'ExamFine', xv.collectFine), x.collectFine);
router.post('/:examId/fines/:fineId/waive', ...guard('waive', 'ExamFine', xv.waiveFine), x.waiveFine);
router.patch('/:examId/fines/:fineId/fee-card', ...guard('create', 'ExamFine', xv.fineOnFeeCard), x.setFineOnFeeCard);
router.delete('/:examId/fines/:fineId', ...guard('delete', 'ExamFine', xv.fineId), x.removeFine);
// Step 38: sitting plan
router.get('/:examId/sitting-plan', ...guard('read', 'Exam', xv.planDay), x.plan);
router.post('/:examId/sitting-plan', ...guard('update', 'Exam', xv.makePlan), x.makePlan);
router.delete('/:examId/sitting-plan', ...guard('update', 'Exam', xv.planDay), x.clearPlan);
router.post('/:examId/sitting-plan/copy', ...guard('update', 'Exam', xv.copyPlan), x.copyPlan);
router.put('/:examId/sitting-plan/seats/:enrollmentId', ...guard('update', 'Exam', xv.moveSeat), x.moveSeat);
// Step 42: superintendent, deputy and hall supervisors; the supervisor writes the sheet numbers
// of the students in their hall (checked in the service: the duty decides, not the role)
router.put('/:examId/duties', ...guard('update', 'Exam', xv.duties), x.saveDuties);
router.get('/:examId/hall', ...guard('read', 'Exam', xv.hall), x.hall);
router.put('/:examId/hall', ...guard('read', 'Exam', xv.saveHall), x.saveHall);

// Papers (files)
router.get('/:examId/files', ...either([['read', 'ExamPaperFile'], ['upload', 'ExamPaperFile']], v.files), c.files);
router.post('/:examId/papers/:paperId/files', authenticate, loadAbility, requirePermission('upload', 'ExamPaperFile'),
  upload.single('file'), ...v.upload, validate, c.upload);
router.patch('/:examId/files/:fileId', ...guard('update', 'ExamPaperFile', v.updateFile), c.updateFile);
router.delete('/:examId/files/:fileId', ...guard('upload', 'ExamPaperFile', v.fileId), c.deleteFile);

module.exports = router;
