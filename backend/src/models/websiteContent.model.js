const { DataTypes } = require('sequelize');

// Public website → the text of its pages, one row per section (general, about, principal,
// admissions, contact, campuses). `data` is JSON; missing fields fall back to the defaults in
// modules/website/utils/defaults.js. Edited by Super Admin only.
module.exports = (sequelize) => sequelize.define('WebsiteContent', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  section: { type: DataTypes.STRING(40), allowNull: false, unique: 'uq_website_content_section' },
  data: {
    type: DataTypes.TEXT('medium'),
    allowNull: true,
    get() {
      const raw = this.getDataValue('data');
      if (!raw) return {};
      try { return JSON.parse(raw); } catch { return {}; }
    },
    set(v) { this.setDataValue('data', v == null ? null : JSON.stringify(v)); },
  },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'website_content',
  timestamps: true,
  personTitle: false,
});
