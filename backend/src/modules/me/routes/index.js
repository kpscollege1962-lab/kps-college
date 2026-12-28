const { Router } = require('express');

const router = Router();

router.use('/fee-challans', require('./myFees.routes'));
// Own classwork and homework (students): view, hand in, take back.
router.use('/homework', require('./myHomework.routes'));
// Own exams (students): date sheets, roll number / admit card, shared papers, published results.
{
  const authenticate = require('../../../middlewares/authenticate');
  const exams = require('../../exams/controllers/exams.controller');
  router.get('/exams', authenticate, exams.myExams);
  router.get('/exams/progress', authenticate, exams.myProgress); // step 38 (before /:examId)
  router.get('/exams/:examId/result', authenticate, exams.myResult);
}
// Course content of the student's own class (visible PDFs, by subject and chapter).
{
  const authenticate = require('../../../middlewares/authenticate');
  const validate = require('../../../middlewares/validate');
  const lv = require('../../lecture/validators/lecture.validator');
  const lc = require('../../lecture/controllers/lecture.controller');
  router.get('/course-content', authenticate, ...lv.my, validate, lc.myMaterials);
  router.get('/course-content/:materialId', authenticate, ...lv.materialId, validate, lc.myMaterial);
  router.get('/syllabus', authenticate, lc.mySyllabus);
}
// Own payslips (staff): approved and paid payrolls only.
router.get('/payslips', require('../../../middlewares/authenticate'), require('../../finance/controllers/finance.controller').myPayslips);
// Own cards & certificates (students, staff): issued and not withdrawn.
router.get('/cards', require('../../../middlewares/authenticate'), require('../../cards/controllers/cards.controller').myCards);
// Own library books and fines (students, staff)
router.get('/library', require('../../../middlewares/authenticate'), require('../../library/controllers/library.controller').mine);
// Own disciplinary record (students): the records on their profile, at every campus
router.get('/discipline', require('../../../middlewares/authenticate'), require('../../discipline/controllers/discipline.controller').myRecords);
// Own class timetable (students): their class + section only
router.get('/timetable', require('../../../middlewares/authenticate'), async (req, res, next) => {
  try {
    const data = await require('../../timetable/services/myClassTimetable.service').myClassTimetable(req.user.id);
    res.json(require('../../../utils/ApiResponse').success('My timetable', data));
  } catch (err) { next(err); }
});
// Notices meant for me; my requests (students: leave, complaints, documents)
router.use('/', require('../../requests/routes/requests.routes').meRouter);
router.use('/', require('./myAccount.routes')); // profile, contact, photo, password

module.exports = router;