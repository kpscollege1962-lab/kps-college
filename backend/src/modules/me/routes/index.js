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
  router.get('/exams/:examId/result', authenticate, exams.myResult);
}
// Own payslips (staff): approved and paid payrolls only.
router.get('/payslips', require('../../../middlewares/authenticate'), require('../../finance/controllers/finance.controller').myPayslips);
router.use('/', require('./myAccount.routes')); // profile, contact, photo, password

module.exports = router;