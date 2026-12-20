// Public website: announcements and gallery pictures may belong to one campus (NULL = whole school).
module.exports = ({ WebsiteAnnouncement, WebsiteGalleryPhoto, Campus, User, PortalNotice }) => {
  WebsiteAnnouncement.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  WebsiteAnnouncement.belongsTo(PortalNotice, { foreignKey: 'portal_notice_id', as: 'portalNotice' });
  WebsiteAnnouncement.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
  WebsiteGalleryPhoto.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
};
