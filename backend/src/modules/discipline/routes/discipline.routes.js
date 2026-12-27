const { Router } = require('express');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const upload            = require('../../../middlewares/upload');
const { defineAbilityFor } = require('../../../casl/ability.factory');
const { studentCampus } = require('../../../middlewares/scopedAbility');
const v = require('../validators/discipline.validator');
const c = require('../controllers/discipline.controller');

const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];
// multipart: the file is read before the fields are checked
const guardUpload = (action, subject, rules = []) => [authenticate, loadAbility, upload.single('file'), ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/discipline (Chief Proctor, office, PRO)
const router = Router({ mergeParams: true });
// the rules and regulations: everyone signed in reads them (students too)
router.get('/rules', authenticate, loadAbility, ...v.rulesList, validate, c.rules);
router.post('/rules', ...guard('create', 'DisciplineRule', v.createRule), c.createRule);
router.patch('/rules/:ruleId', ...guard('update', 'DisciplineRule', v.updateRule), c.updateRule);
router.delete('/rules/:ruleId', ...guard('delete', 'DisciplineRule', v.ruleId), c.deleteRule);

router.get('/people', ...guard('create', 'DisciplineRecord', v.people), c.people);
router.get('/records', ...guard('read', 'DisciplineRecord', v.recordsList), c.records);
router.post('/records', ...guardUpload('create', 'DisciplineRecord', v.createRecord), c.createRecord);
router.delete('/records/:recordId', ...guard('delete', 'DisciplineRecord', v.recordId), c.deleteRecord);

router.get('/clearance', ...guard('read', 'DisciplineClearance', v.clearanceList), c.clearances);
router.get('/clearance/students/:studentId', ...guard('read', 'DisciplineClearance', v.studentId), c.clearanceStatus);
router.post('/clearance/students/:studentId/close', ...guard('create', 'DisciplineClearance', v.close), c.close);
router.post('/clearance/:clearanceId/reopen', ...guard('reopen', 'DisciplineClearance', v.reopen), c.reopen);

// Mounted at /discipline/students (the student's profile): the ability of the STUDENT'S campus
// (never a campus sent by the browser), like /students/:studentId
const forStudentCampus = async (req, res, next) => {
  try {
    req.campusId = await studentCampus(parseInt(req.params.studentId, 10) || null);
    req.ability = await defineAbilityFor(req.user, req.campusId);
    next();
  } catch (err) {
    next(err);
  }
};
const studentRouter = Router({ mergeParams: true });
studentRouter.get('/:studentId/records', authenticate, forStudentCampus, ...v.studentId, validate, requirePermission('read', 'DisciplineRecord'), c.studentRecords);
studentRouter.post('/:studentId/records', authenticate, forStudentCampus, upload.single('file'), ...v.createStudentRecord, validate, requirePermission('create', 'DisciplineRecord'), c.createStudentRecord);
studentRouter.delete('/:studentId/records/:recordId', authenticate, forStudentCampus, ...v.studentId, ...v.recordId, validate, requirePermission('delete', 'DisciplineRecord'), c.deleteStudentRecord);

module.exports = { router, studentRouter };
