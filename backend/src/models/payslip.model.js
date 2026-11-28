const { DataTypes } = require('sequelize');

// One staff member's pay in a payroll run. gross = basic + allowances + bonus;
// net = gross - deductions - unpaid-leave deduction - advance recovery.
module.exports = (sequelize) => sequelize.define('Payslip', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  payroll_run_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'payroll_runs', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  staff_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'staff', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  basic: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  allowances: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  deductions: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
  bonus: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  unpaid_days: { type: DataTypes.DECIMAL(5, 1), allowNull: false, defaultValue: 0 },
  unpaid_deduction: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  advance_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'staff_advances', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  advance_recovery: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  gross: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  total_deductions: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  net: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  note: { type: DataTypes.STRING(255), allowNull: true },
}, {
  tableName: 'payslips',
  timestamps: true,
  indexes: [{ unique: true, fields: ['payroll_run_id', 'staff_id'], name: 'uq_payslip_run_staff' }],
});
