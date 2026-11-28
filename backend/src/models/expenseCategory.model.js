const { DataTypes } = require('sequelize');

// Expense categories (school-wide): Utilities, Rent, Stationery... Switched off, never deleted.
module.exports = (sequelize) => sequelize.define('ExpenseCategory', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  name: { type: DataTypes.STRING(100), allowNull: false, unique: 'uq_expense_category_name' },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
  tableName: 'expense_categories',
  timestamps: true,
});
