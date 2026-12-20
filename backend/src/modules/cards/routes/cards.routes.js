const { Router } = require('express');
const multer = require('multer');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const ApiError = require('../../../utils/ApiError');
const v = require('../validators/cards.validator');
const c = require('../controllers/cards.controller');

// Mounted at /campuses/:campusId/cards. CASL CardTemplate / CardIssue: Super Admin, School Admin,
// Campus Admin (own campus) manage; Principal reads.
const router = Router({ mergeParams: true });
const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// a picture for a design: one file, 5 MB, field "picture"
const assetUpload = (req, res, next) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).single('picture')(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(422, 'The picture must be under 5 MB'));
  return next(new ApiError(422, err.message));
});

router.get('/templates', ...guard('read', 'CardTemplate', v.listTemplates), c.listTemplates);
router.post('/templates', ...guard('create', 'CardTemplate', v.createTemplate), c.createTemplate);
router.post('/assets', authenticate, loadAbility, requirePermission('update', 'CardTemplate'), assetUpload, c.uploadAsset);
router.get('/templates/:templateId', ...guard('read', 'CardTemplate', v.templateId), c.getTemplate);
router.patch('/templates/:templateId', ...guard('update', 'CardTemplate', v.updateTemplate), c.updateTemplate);

router.get('/sample', ...guard('read', 'CardTemplate'), c.sample);

// Printouts (admit card, result card, fee card, roll slip): the design each one uses at this campus.
// print-design is for whoever prints (students print their own admit card): any signed-in user.
router.get('/uses', ...guard('read', 'CardTemplate'), c.listUses);
router.put('/uses/:purpose', ...guard('update', 'CardTemplate', v.setUse), c.setUse);
router.get('/print-design/:purpose', authenticate, ...v.purpose, validate, c.printDesign);
router.post('/documents/:templateId/print', ...guard('read', 'CardIssue', v.documentPrint), c.documentPrint);
router.get('/people', ...guard('read', 'CardIssue', v.people), c.people);
router.get('/people/:type/:personId', ...guard('read', 'CardTemplate', v.person), c.person);

router.get('/issues', ...guard('read', 'CardIssue'), c.listIssues);
router.post('/issues', ...guard('create', 'CardIssue', v.createIssue), c.createIssue);
router.get('/issues/:issueId', ...guard('read', 'CardIssue', v.issueId), c.getIssue);
router.patch('/issues/:issueId', ...guard('update', 'CardIssue', v.updateIssue), c.updateIssue);
router.post('/issues/:issueId/withdraw', ...guard('update', 'CardIssue', v.withdraw), c.withdrawIssue);
router.post('/issues/:issueId/reissue', ...guard('update', 'CardIssue', v.issueId), c.reissue);
router.patch('/issues/:issueId/items/:itemId', ...guard('update', 'CardIssue', v.updateItem), c.updateItem);

module.exports = router;
