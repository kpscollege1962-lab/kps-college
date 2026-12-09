const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const validate = require('../../../middlewares/validate');
const { photoUpload } = require('../../../utils/personPhoto');
const { listRules, updateStudentRules, photoRules } = require('../validators/formClass.validator');
const ctrl = require('../controllers/formClass.controller');

// Mounted at /teacher/form-class. Class in-charge (Period 1 teacher) only: checked in the service.
const router = Router();

router.get('/students', authenticate, listRules, validate, ctrl.listStudents);
router.patch('/students/:studentId', authenticate, updateStudentRules, validate, ctrl.updateStudent);
router.post('/students/:studentId/photo', authenticate, photoRules, validate, photoUpload, ctrl.savePhoto);
router.delete('/students/:studentId/photo', authenticate, photoRules, validate, ctrl.removePhoto);

module.exports = router;
