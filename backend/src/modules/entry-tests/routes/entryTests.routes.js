const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const upload            = require('../../../middlewares/upload');
const v = require('../validators/entryTests.validator');
const c = require('../controllers/entryTests.controller');

// Mounted at /campuses/:campusId/entry-tests
// EntryTest: the test itself, subjects, marks, result (exam office / Campus Admin manage).
// EntryTestApplicant: registration (receptionist too), fee (collectFee: also accountant), admit
// (Campus Admin, Super Admin).
const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];
const multipart = (action, subject, rules) => [authenticate, loadAbility, requirePermission(action, subject), upload.single('photo'), ...rules, validate];

router.get('/', ...guard('read', 'EntryTest'), c.list);
router.post('/', ...guard('create', 'EntryTest', v.create), c.create);
router.get('/next-gr-no', ...guard('admit', 'EntryTestApplicant'), c.nextGr);
router.get('/:testId', ...guard('read', 'EntryTest', v.testId), c.get);
router.patch('/:testId', ...guard('update', 'EntryTest', v.update), c.update);
router.post('/:testId/status', ...guard('update', 'EntryTest', v.status), c.status);
router.delete('/:testId', ...guard('delete', 'EntryTest', v.testId), c.remove);
router.put('/:testId/classes/:classGroupId/papers', ...guard('update', 'EntryTest', v.classPapers), c.classPapers);

router.get('/:testId/applicants', ...guard('read', 'EntryTestApplicant', v.applicants), c.applicants);
router.post('/:testId/applicants', ...multipart('create', 'EntryTestApplicant', v.createApplicant), c.createApplicant);
router.patch('/:testId/applicants/:applicantId', ...multipart('update', 'EntryTestApplicant', v.updateApplicant), c.updateApplicant);
router.delete('/:testId/applicants/:applicantId', ...guard('update', 'EntryTestApplicant', v.applicantId), c.deleteApplicant);
router.post('/:testId/applicants/:applicantId/fee', ...guard('collectFee', 'EntryTestApplicant', v.fee), c.fee);
// Taking a received fee back voids the cash-book entry: the office (Campus Admin) only.
router.post('/:testId/applicants/:applicantId/fee/undo', ...guard('voidFee', 'EntryTestApplicant', v.undoFee), c.undoFee);
router.post('/:testId/roll-numbers', ...guard('update', 'EntryTest', v.rollNumbers), c.rollNumbers);

router.get('/:testId/marks', ...guard('read', 'EntryTest', v.marks), c.marks);
router.put('/:testId/marks', ...guard('update', 'EntryTest', v.saveMarks), c.saveMarks);
router.get('/:testId/merit-list', ...guard('read', 'EntryTest', v.merit), c.merit);
router.post('/:testId/applicants/:applicantId/decision', ...guard('admit', 'EntryTestApplicant', v.decision), c.decision);
router.post('/:testId/applicants/:applicantId/admit', ...guard('admit', 'EntryTestApplicant', v.admit), c.admit);

module.exports = router;
