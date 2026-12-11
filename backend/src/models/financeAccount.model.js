const { DataTypes } = require('sequelize');

// A place money is kept: a campus's cash in hand or a bank account. campus_id NULL = a bank account
// for ALL campuses (step 26): every campus can use it; each ledger row keeps its own campus. Its balance is the opening
// balance plus every non-voided ledger row (finance_transactions). Switched off, never deleted.
module.exports = (sequelize) => sequelize.define('FinanceAccount', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'campuses', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  name: { type: DataTypes.STRING(120), allowNull: false },
  type: { type: DataTypes.ENUM('cash', 'bank'), allowNull: false },
  bank_name: { type: DataTypes.STRING(120), allowNull: true },
  account_no: { type: DataTypes.STRING(60), allowNull: true },
  opening_balance: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  opening_date: { type: DataTypes.DATEONLY, allowNull: false },
  // printed on fee challans (one or several bank accounts); added by scripts/addStep12.js
  on_challan: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, comment: 'Default account of its type for the campus (fee cash goes to the default cash account)' },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
  tableName: 'finance_accounts',
  timestamps: true,
  indexes: [{ fields: ['campus_id'], name: 'idx_fin_account_campus' }],
});
