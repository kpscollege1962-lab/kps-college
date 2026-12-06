const { DataTypes } = require('sequelize');

// Public website → gallery. One row per picture, grouped by `album` (free text: "Annual Day 2026").
// is_featured = also shown in the home page slideshow. Files live in uploads/website/gallery.
module.exports = (sequelize) => sequelize.define('WebsiteGalleryPhoto', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  album: { type: DataTypes.STRING(80), allowNull: false, defaultValue: 'General' },
  caption: { type: DataTypes.STRING(200), allowNull: true },
  image_url: { type: DataTypes.STRING(500), allowNull: false },
  image_public_id: { type: DataTypes.STRING(255), allowNull: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'campuses', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  is_featured: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  is_published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  uploaded_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'website_gallery_photos',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['album'], name: 'ix_web_gallery_album' }],
});
