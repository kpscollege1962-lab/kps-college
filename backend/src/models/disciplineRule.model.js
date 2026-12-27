const { DataTypes } = require('sequelize');

// The school's disciplinary rules and regulations, per campus (client, Dec 2026). Everyone signed in
// reads them (students too); the Chief Proctor (and the admins) add / edit them; only the Super Admin
// deletes one. `is_active` false = kept but not shown to students / staff.
module.exports = (sequelize) => sequelize.define('DisciplineRule', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  title: { type: DataTypes.STRING(200), allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: true },
  sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'discipline_rules',
  timestamps: true,
  indexes: [{ fields: ['campus_id', 'sort_order'], name: 'ix_discipline_rule_campus' }],
});
