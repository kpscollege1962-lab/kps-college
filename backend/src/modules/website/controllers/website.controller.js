const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/website.service');

const ok = (res, msg, data) => res.json(ApiResponse.success(msg, data));

module.exports = {
  // public (no sign-in)
  site: async (req, res) => ok(res, 'Website', await s.publicSite()),
  announcementsPage: async (req, res) => ok(res, 'Announcements', await s.publicAnnouncements()),
  galleryPage: async (req, res) => ok(res, 'Gallery', await s.publicGallery()),
  admissionsPage: async (req, res) => ok(res, 'Admissions', await s.publicAdmissions()),

  // announcements (Super Admin, School Admin)
  listAnnouncements: async (req, res) => ok(res, 'Announcements', await s.listAnnouncements()),
  createAnnouncement: async (req, res) => ok(res, 'Announcement added', await s.createAnnouncement(matchedData(req), req.user.id)),
  updateAnnouncement: async (req, res) => {
    const { id, ...data } = matchedData(req);
    ok(res, 'Announcement saved', await s.updateAnnouncement(id, data, req.user.id));
  },
  deleteAnnouncement: async (req, res) => ok(res, 'Announcement removed', await s.deleteAnnouncement(matchedData(req).id)),

  // gallery (Super Admin, School Admin)
  listGallery: async (req, res) => ok(res, 'Gallery', await s.listGallery()),
  addPhotos: async (req, res) => ok(res, 'Pictures added', await s.addPhotos({ ...matchedData(req), files: req.files }, req.user.id)),
  updatePhoto: async (req, res) => {
    const { id, ...data } = matchedData(req);
    ok(res, 'Picture saved', await s.updatePhoto(id, data));
  },
  renameAlbum: async (req, res) => ok(res, 'Album renamed', await s.renameAlbum(matchedData(req))),
  deletePhoto: async (req, res) => ok(res, 'Picture removed', await s.deletePhoto(matchedData(req).id)),

  // page text (Super Admin)
  content: async (req, res) => ok(res, 'Website content', await s.adminContent()),
  saveSection: async (req, res) => {
    const { section, data } = matchedData(req);
    ok(res, 'Saved', await s.saveSection(section, data, req.user.id));
  },
  savePrincipalPhoto: async (req, res) => ok(res, 'Photo saved', await s.savePrincipalPhoto(req.file, req.user.id)),
  removePrincipalPhoto: async (req, res) => ok(res, 'Photo removed', await s.removePrincipalPhoto(req.user.id)),
};
