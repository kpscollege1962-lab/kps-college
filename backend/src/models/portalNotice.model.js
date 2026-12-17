const { DataTypes } = require('sequelize');

// Portal notices / alerts (inside the school software, not the public website): written by the
// office for everyone, students or staff; one campus or every campus (campus_id NULL); students of
// one class only (class_group_id). Shown while published and starts_on <= today <= ends_on (no end =
// until removed). Step 27.
module.exports = (sequelize) => sequelize.define('PortalNotice', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  title: { type: DataTypes.STRING(200), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: true },
  audience: { type: DataTypes.ENUM('everyone', 'students', 'staff'), allowNull: false, defaultValue: 'everyone' },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  starts_on: { type: DataTypes.DATEONLY, allowNull: false },
  ends_on: { type: DataTypes.DATEONLY, allowNull: true },
  is_important: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  is_published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'portal_notices',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['is_published', 'starts_on', 'ends_on'], name: 'ix_portal_notice_live' }],
});
