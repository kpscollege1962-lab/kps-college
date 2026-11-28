const { DataTypes } = require('sequelize');

// The money ledger (single entry): every rupee in or out of a finance account. Fee payments,
// other income, approved expenses, salaries, staff advances and transfers each write rows here.
// Never deleted: a mistake is voided (voided_at / by / reason) and stops counting.
module.exports = (sequelize) => sequelize.define('FinanceTransaction', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'campuses', key: 'id' },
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
  txn_date: { type: DataTypes.DATEONLY, allowNull: false },
  direction: { type: DataTypes.ENUM('in', 'out'), allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  source_type: {
    type: DataTypes.ENUM('fee_payment', 'other_income', 'expense', 'salary', 'advance', 'transfer', 'adjustment'),
    allowNull: false,
  },
  source_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, comment: 'fee_payments / expenses / payslips / staff_advances id' },
  transfer_group: { type: DataTypes.STRING(40), allowNull: true, comment: 'Links the out and in rows of one transfer' },
  category: { type: DataTypes.STRING(100), allowNull: true, comment: 'Other income: e.g. Canteen rent, Donation' },
  description: { type: DataTypes.STRING(255), allowNull: true },
  reference_no: { type: DataTypes.STRING(100), allowNull: true },
  created_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  voided_at: { type: DataTypes.DATE, allowNull: true },
  voided_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  void_reason: { type: DataTypes.STRING(255), allowNull: true },
}, {
  tableName: 'finance_transactions',
  timestamps: true,
  indexes: [
    { fields: ['campus_id', 'txn_date'], name: 'idx_fin_txn_campus_date' },
    { fields: ['account_id', 'txn_date'], name: 'idx_fin_txn_account_date' },
    { fields: ['source_type', 'source_id'], name: 'idx_fin_txn_source' },
  ],
});
