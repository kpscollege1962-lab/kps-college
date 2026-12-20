const { DataTypes } = require('sequelize');

// Public website → announcements (the sliding strip on the home page and the Announcements page).
// Written by Super Admin / School Admin. Shown while published and starts_on <= today <= ends_on
// (no end = until removed). campus_id NULL = the whole school.
module.exports = (sequelize) => sequelize.define('WebsiteAnnouncement', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  title: { type: DataTypes.STRING(200), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: true },
  link_url: { type: DataTypes.STRING(500), allowNull: true },
  link_label: { type: DataTypes.STRING(60), allowNull: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'campuses', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  starts_on: { type: DataTypes.DATEONLY, allowNull: false },
  ends_on: { type: DataTypes.DATEONLY, allowNull: true },
  is_pinned: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  is_published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  // the portal notice made from it for everyone / students / staff (step 36); NULL = website only
  portal_notice_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'portal_notices', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'website_announcements',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['is_published', 'starts_on', 'ends_on'], name: 'ix_web_ann_live' }],
});
