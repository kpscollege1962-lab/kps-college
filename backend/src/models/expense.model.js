const { DataTypes } = require('sequelize');

// An expense of a campus. Entered (pending) by the accountant, approved by an admin: only then does
// money leave the account (a ledger row). `is_shared` = a school-wide cost this campus paid (e.g.
// rent of the whole school): shown apart in profit / loss. Never deleted: rejected or cancelled.
module.exports = (sequelize) => sequelize.define('Expense', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'campuses', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  category_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'expense_categories', key: 'id' },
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
  expense_date: { type: DataTypes.DATEONLY, allowNull: false },
  amount: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  paid_to: { type: DataTypes.STRING(150), allowNull: true },
  description: { type: DataTypes.STRING(255), allowNull: true },
  reference_no: { type: DataTypes.STRING(100), allowNull: true, comment: 'Bill / invoice / cheque no' },
  bill_url: { type: DataTypes.STRING(500), allowNull: true, comment: 'Photo or PDF of the bill (Cloudinary)' },
  is_shared: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  status: { type: DataTypes.ENUM('pending', 'approved', 'rejected', 'cancelled'), allowNull: false, defaultValue: 'pending' },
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
  closed_by: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  closed_reason: { type: DataTypes.STRING(255), allowNull: true, comment: 'Why it was rejected or cancelled' },
}, {
  tableName: 'expenses',
  timestamps: true,
  indexes: [
    { fields: ['campus_id', 'expense_date'], name: 'idx_expense_campus_date' },
    { fields: ['status'], name: 'idx_expense_status' },
  ],
});
