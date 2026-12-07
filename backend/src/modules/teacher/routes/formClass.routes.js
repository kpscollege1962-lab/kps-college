const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const validate = require('../../../middlewares/validate');
const { listRules, updateStudentRules } = require('../validators/formClass.validator');
const ctrl = require('../controllers/formClass.controller');

// Mounted at /teacher/form-class. Class in-charge (Period 1 teacher) only: checked in the service.
const router = Router();

router.get('/students', authenticate, listRules, validate, ctrl.listStudents);
router.patch('/students/:studentId', authenticate, updateStudentRules, validate, ctrl.updateStudent);

module.exports = router;
