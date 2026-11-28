const { DataTypes } = require('sequelize');

// A student sitting an exam: their roll number, and the form master's remarks for the DMC.
module.exports = (sequelize) => sequelize.define('ExamCandidate', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  roll_no: { type: DataTypes.STRING(20), allowNull: true },
  remarks: { type: DataTypes.STRING(500), allowNull: true },
  remarks_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_candidates',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['exam_id', 'enrollment_id'], name: 'uq_exam_candidate' },
    { unique: true, fields: ['exam_id', 'roll_no'], name: 'uq_exam_roll_no' },
  ],
});
