const { DataTypes } = require('sequelize');
const { PRINTOUT_KINDS } = require('../constants/cardKinds');

// Cards & certificates → Printouts: which design a campus prints for each printout
// (purpose = admit_card | result_card | fee_card | roll_slip). template_id NULL or no row = the
// built-in layout. One row per campus + purpose.
module.exports = (sequelize) => sequelize.define('CardTemplateUse', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  purpose: { type: DataTypes.ENUM(...PRINTOUT_KINDS), allowNull: false },
  template_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'card_templates', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'card_template_uses',
  timestamps: true,
  personTitle: false,
  indexes: [{ unique: true, fields: ['campus_id', 'purpose'], name: 'uq_card_use_campus_purpose' }],
});
