const { Router } = require('express');
const c = require('../controllers/website.controller');

// Mounted at /public/website: the school's public website. No sign-in; only published
// announcements / pictures and the page text (never names of who wrote them).
const router = Router();

router.get('/', c.site);
router.get('/announcements', c.announcementsPage);
router.get('/gallery', c.galleryPage);
router.get('/admissions', c.admissionsPage);

module.exports = router;
