const { DataTypes } = require('sequelize');

// A staff member's monthly pay from `effective_from`: basic + allowances - deductions. A raise is a
// new row (history kept); payroll uses the latest row effective on or before the month's end.
module.exports = (sequelize) => sequelize.define('StaffSalaryStructure', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'campuses', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  staff_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'staff', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  effective_from: { type: DataTypes.DATEONLY, allowNull: false },
  basic: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  allowances: { type: DataTypes.JSON, allowNull: false, defaultValue: [], comment: '[{ name, amount }] e.g. House rent, Conveyance' },
  deductions: { type: DataTypes.JSON, allowNull: false, defaultValue: [], comment: '[{ name, amount }] e.g. Income tax, Provident fund' },
  note: { type: DataTypes.STRING(255), allowNull: true },
  created_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
}, {
  tableName: 'staff_salary_structures',
  timestamps: true,
  indexes: [{ fields: ['campus_id', 'staff_id', 'effective_from'], name: 'idx_salary_structure_staff' }],
});
