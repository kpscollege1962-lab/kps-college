const { DataTypes } = require('sequelize');

// Money given to a staff member ahead of salary (or a loan), recovered from payslips in
// instalments. Giving it is a ledger row out of the account; recoveries come with each payroll.
module.exports = (sequelize) => sequelize.define('StaffAdvance', {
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
  account_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'finance_accounts', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  given_date: { type: DataTypes.DATEONLY, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  installment: { type: DataTypes.DECIMAL(12, 2), allowNull: false, comment: 'Recovered from each payslip until repaid' },
  recovered: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  status: { type: DataTypes.ENUM('open', 'closed', 'cancelled'), allowNull: false, defaultValue: 'open' },
  note: { type: DataTypes.STRING(255), allowNull: true },
  created_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
}, {
  tableName: 'staff_advances',
  timestamps: true,
  indexes: [{ fields: ['campus_id', 'staff_id'], name: 'idx_staff_advance_staff' }],
});
