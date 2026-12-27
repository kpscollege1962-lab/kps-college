const { DataTypes } = require('sequelize');

// A student's discipline account closed by the Chief Proctor (discipline clearance): like the fee
// clearance, a condition for the school leaving certificate (SLC). Reopening keeps the row (status
// 'reopened', who / when / why); closing again adds a new row. At most one 'closed' row per student.
module.exports = (sequelize) => sequelize.define('DisciplineClearance', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'students', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'enrollments', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  status: { type: DataTypes.ENUM('closed', 'reopened'), allowNull: false, defaultValue: 'closed' },
  note: { type: DataTypes.STRING(300), allowNull: true },
  // how many disciplinary records the student had when it was closed
  records_count: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  closed_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  closed_at: { type: DataTypes.DATE, allowNull: false },
  reopened_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  reopened_at: { type: DataTypes.DATE, allowNull: true },
  reopen_reason: { type: DataTypes.STRING(300), allowNull: true },
}, {
  tableName: 'discipline_clearances',
  timestamps: true,
  indexes: [
    { fields: ['student_id', 'status'], name: 'ix_discipline_clearance_student' },
    { fields: ['campus_id', 'status'], name: 'ix_discipline_clearance_campus' },
  ],
});
