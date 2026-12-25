const { Router } = require('express');
const fs = require('fs');
const multer = require('multer');
const { TEMP_DIR, removeTemp } = require('../../../utils/localFiles');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const ApiError          = require('../../../utils/ApiError');
const v = require('../validators/lecture.validator');
const c = require('../controllers/lecture.controller');

// Mounted at /campuses/:campusId/lecture
// CASL subject CourseMaterial: manage = office (every class, hide / delete / restore), read = view
// everything (Principal, School Admin, Exam Controller), teach = a teacher's own timetable classes +
// subjects (narrowed in the service). Whiteboards are personal (always the signed-in user's own).
const router = Router({ mergeParams: true });
const anyOf = (pairs) => (req, _res, next) => (pairs.some(([a, s]) => req.ability.can(a, s)) ? next() : next(new ApiError(403, 'You do not have permission to do this')));
const READ = anyOf([['read', 'CourseMaterial'], ['teach', 'CourseMaterial']]);
const TEACH = anyOf([['manage', 'CourseMaterial'], ['teach', 'CourseMaterial']]);
const r = (rules = []) => [authenticate, loadAbility, ...rules, validate, READ];
const t = (rules = []) => [authenticate, loadAbility, ...rules, validate, TEACH];
const office = (rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission('manage', 'CourseMaterial')];

// Course PDFs: up to 200 MB (user, Dec 2026), PDF only (the service also checks the file's first
// bytes). Written to a temp file on disk (never held in memory), moved into uploads on save; the
// temp file is removed when the request ends, whatever happened.
const MAX_MB = 200;
fs.mkdirSync(TEMP_DIR, { recursive: true });
const pdfUpload = multer({
  storage: multer.diskStorage({ destination: TEMP_DIR }),
  limits: { fileSize: MAX_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => (file.mimetype === 'application/pdf' || /\.pdf$/i.test(file.originalname ?? '')
    ? cb(null, true)
    : cb(new ApiError(422, 'Only PDF files can be uploaded as course content'))),
}).single('file');
const pdf = (req, res, next) => pdfUpload(req, res, (err) => {
  res.on('close', () => removeTemp(req.file));
  if (err?.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, `The PDF is larger than ${MAX_MB} MB`));
  return next(err);
});

router.get('/options', ...r(), c.options);

// Lecture → Syllabus (yearly plan per class + subject)
router.get('/syllabus', ...r(v.syllabusList), c.syllabusList);
router.get('/syllabus/class/:classGroupId', ...r(v.syllabusClass), c.syllabusClass);
router.post('/syllabus/plans/:planId/approve', ...office(v.syllabusPlan), c.syllabusApprove);
router.post('/syllabus/plans/:planId/send-back', ...office(v.syllabusSendBack), c.syllabusSendBack);
router.patch('/syllabus/items/:itemId/done', ...t(v.syllabusDone), c.syllabusDone);
router.get('/syllabus/:classGroupId/:subjectId', ...r(v.syllabusPair), c.syllabusGet);
router.put('/syllabus/:classGroupId/:subjectId', ...t(v.syllabusSave), c.syllabusSave);
router.get('/coverage', ...r(), c.coverage);

router.get('/materials', ...r(v.materials), c.materials);
router.get('/materials/deleted', ...office(), c.deleted);
router.get('/materials/:materialId', ...r(v.materialId), c.material);
router.post('/materials', authenticate, loadAbility, TEACH, pdf, ...v.createMaterial, validate, c.createMaterial);
router.patch('/materials/:materialId', authenticate, loadAbility, TEACH, pdf, ...v.updateMaterial, validate, c.updateMaterial);
router.put('/materials/:materialId/chapters', ...t(v.saveChapters), c.saveChapters);
router.delete('/materials/:materialId', ...t(v.materialId), c.deleteMaterial);
router.post('/materials/:materialId/restore', ...office(v.materialId), c.restoreMaterial);
router.delete('/materials/:materialId/permanent', ...office(v.materialId), c.purgeMaterial);

router.get('/boards', ...t(), c.boards);
router.post('/boards', ...t(v.openBoard), c.openBoard);
router.get('/boards/:boardId', ...t(v.boardId), c.board);
router.patch('/boards/:boardId', ...t(v.updateBoard), c.updateBoard);
router.put('/boards/:boardId/pages/:pageNo', ...t(v.savePage), c.savePage);
router.delete('/boards/:boardId/pages/:pageNo', ...t(v.page), c.deletePage);
router.delete('/boards/:boardId', ...t(v.boardId), c.deleteBoard);

router.get('/logs', ...r(v.logs), c.logs);
router.post('/logs', ...t(v.createLog), c.createLog);
router.patch('/logs/:logId', ...t(v.updateLog), c.updateLog);
router.delete('/logs/:logId', ...t(v.logId), c.deleteLog);

module.exports = router;
