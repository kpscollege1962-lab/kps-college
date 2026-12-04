const { DataTypes } = require('sequelize');

// A student's old unpaid fee from before the software (baqaya), entered once per session in
// Fee setup → Opening balance. The next challan generated for the student adds it as an arrears
// line ("Previous dues") and records which challan it went into (carried_challan_id); cancelling
// that challan frees it again.
module.exports = (sequelize) => sequelize.define('FeeOpeningBalance', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  note: { type: DataTypes.STRING(255), allowNull: true },
  carried_challan_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'fee_challans', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'fee_opening_balances',
  timestamps: true,
  indexes: [{ unique: true, fields: ['session_id', 'enrollment_id'], name: 'uq_opening_balance_enrollment' }],
});
