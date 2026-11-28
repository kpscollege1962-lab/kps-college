const { DataTypes } = require('sequelize');

// One campus's payroll for one month: draft (payslips editable) -> approved (locked) -> paid
// (salaries leave the account as ledger rows; advance recoveries are booked). A draft or approved
// run can be cancelled; a paid one cannot.
module.exports = (sequelize) => sequelize.define('PayrollRun', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'campuses', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  month: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
  year: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
  status: { type: DataTypes.ENUM('draft', 'approved', 'paid', 'cancelled'), allowNull: false, defaultValue: 'draft' },
  account_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'finance_accounts', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  paid_date: { type: DataTypes.DATEONLY, allowNull: true },
  created_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  approved_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  approved_at: { type: DataTypes.DATE, allowNull: true },
  paid_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
}, {
  tableName: 'payroll_runs',
  timestamps: true,
  indexes: [{ fields: ['campus_id', 'year', 'month'], name: 'idx_payroll_run_period' }],
});
