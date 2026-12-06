// Public website: announcements and gallery pictures may belong to one campus (NULL = whole school).
module.exports = ({ WebsiteAnnouncement, WebsiteGalleryPhoto, Campus, User }) => {
  WebsiteAnnouncement.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  WebsiteAnnouncement.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
  WebsiteGalleryPhoto.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
};
