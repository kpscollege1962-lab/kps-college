const { DataTypes } = require('sequelize');
const { TEMPLATE_KINDS } = require('../constants/cardKinds');

const json = (field) => ({
  type: DataTypes.TEXT('medium'),
  allowNull: true,
  get() {
    const raw = this.getDataValue(field);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  },
  set(v) { this.setDataValue(field, v == null ? null : JSON.stringify(v)); },
});

// Cards & certificates → a design (ID card, certificate, … or a printout design: admit card,
// result card, fee card, roll number slip; see constants/cardKinds.js) made in the designer.
// campus_id NULL = shared by every campus (made by Super Admin / School Admin).
// design = { size: { w, h } (mm), sides: [{ background, elements: [...] }] } (front, optional back).
// Archived templates are hidden; issued cards keep their own copy of the design.
module.exports = (sequelize) => sequelize.define('CardTemplate', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  name: { type: DataTypes.STRING(120), allowNull: false },
  kind: { type: DataTypes.ENUM(...TEMPLATE_KINDS), allowNull: false, defaultValue: 'other' },
  audience: { type: DataTypes.ENUM('student', 'staff', 'any'), allowNull: false, defaultValue: 'student' },
  // the heading a school document is listed under on Printouts ("Letters", "Forms" …); NULL = none (step 70)
  category: { type: DataTypes.STRING(60), allowNull: true },
  design: json('design'),
  is_archived: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'card_templates',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['campus_id'], name: 'idx_card_template_campus' }],
});

module.exports.json = json;
