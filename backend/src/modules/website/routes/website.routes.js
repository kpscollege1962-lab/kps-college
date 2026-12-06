const { Router } = require('express');
const multer = require('multer');
const authenticate      = require('../../../middlewares/authenticate');
const loadAbility       = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate          = require('../../../middlewares/validate');
const ApiError = require('../../../utils/ApiError');
const { photoUpload } = require('../../../utils/personPhoto');
const v = require('../validators/website.validator');
const c = require('../controllers/website.controller');

// Mounted at /website (signed in). Announcements + gallery: Super Admin and School Admin
// (CASL WebsiteAnnouncement / WebsiteGallery). Page text: Super Admin only (WebsiteContent).
const router = Router();
const guard = [authenticate, loadAbility];

// gallery pictures: up to 20 at a time, 8 MB each, field "photos"
const galleryUpload = (req, res, next) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 20 },
}).array('photos', 20)(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(422, 'Each picture must be under 8 MB'));
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') return next(new ApiError(422, 'Up to 20 pictures at a time'));
  return next(new ApiError(422, err.message));
});

router.get('/announcements', ...guard, requirePermission('read', 'WebsiteAnnouncement'), c.listAnnouncements);
router.post('/announcements', ...guard, v.announcementRules(true), validate, requirePermission('create', 'WebsiteAnnouncement'), c.createAnnouncement);
router.patch('/announcements/:id', ...guard, v.announcementRules(false), validate, requirePermission('update', 'WebsiteAnnouncement'), c.updateAnnouncement);
router.delete('/announcements/:id', ...guard, v.idParam, validate, requirePermission('delete', 'WebsiteAnnouncement'), c.deleteAnnouncement);

router.get('/gallery', ...guard, requirePermission('read', 'WebsiteGallery'), c.listGallery);
router.post('/gallery', ...guard, requirePermission('create', 'WebsiteGallery'), galleryUpload, v.uploadRules, validate, c.addPhotos);
router.post('/gallery/rename-album', ...guard, v.renameAlbumRules, validate, requirePermission('update', 'WebsiteGallery'), c.renameAlbum);
router.patch('/gallery/:id', ...guard, v.photoRules, validate, requirePermission('update', 'WebsiteGallery'), c.updatePhoto);
router.delete('/gallery/:id', ...guard, v.idParam, validate, requirePermission('delete', 'WebsiteGallery'), c.deletePhoto);

router.get('/content', ...guard, requirePermission('read', 'WebsiteContent'), c.content);
router.post('/content/principal/photo', ...guard, requirePermission('update', 'WebsiteContent'), photoUpload, c.savePrincipalPhoto);
router.delete('/content/principal/photo', ...guard, requirePermission('update', 'WebsiteContent'), c.removePrincipalPhoto);
router.put('/content/:section', ...guard, v.sectionRules, validate, requirePermission('update', 'WebsiteContent'), c.saveSection);

module.exports = router;
