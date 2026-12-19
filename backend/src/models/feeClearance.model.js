const { DataTypes } = require('sequelize');

// A student's fee account closed by the accounts office (fee clearance), the condition for a
// school leaving certificate (SLC). Allowed only when the student owes nothing at any campus.
// A closed account gets no new challans. Reopening keeps the row (status 'reopened', who / when /
// why); closing again adds a new row. At most one 'closed' row per student at a time.
module.exports = (sequelize) => sequelize.define('FeeClearance', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'students', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  // the enrollment the account was closed on (class / session printed on the clearance slip)
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'enrollments', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  status: { type: DataTypes.ENUM('closed', 'reopened'), allowNull: false, defaultValue: 'closed' },
  note: { type: DataTypes.STRING(300), allowNull: true },
  // what the student had paid and the last month billed, when it was closed (for the slip)
  paid_total: { type: DataTypes.DECIMAL(12, 2), allowNull: false, defaultValue: 0 },
  last_month: { type: DataTypes.STRING(20), allowNull: true },
  closed_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  closed_at: { type: DataTypes.DATE, allowNull: false },
  reopened_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  reopened_at: { type: DataTypes.DATE, allowNull: true },
  reopen_reason: { type: DataTypes.STRING(300), allowNull: true },
}, {
  tableName: 'fee_clearances',
  timestamps: true,
  indexes: [
    { fields: ['student_id', 'status'], name: 'ix_fee_clearance_student' },
    { fields: ['campus_id', 'status'], name: 'ix_fee_clearance_campus' },
  ],
});
