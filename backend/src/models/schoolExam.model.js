const { DataTypes } = require('sequelize');

// One examination for the whole school (both campuses): it links one exam per campus
// (exams.school_exam_id). School-level work (settings, status, date sheet by class level, roll
// numbers across the campuses, combined results / gazette) acts on every linked exam; each campus
// still works on its own exam (marks, award lists, its own results).
module.exports = (sequelize) => sequelize.define('SchoolExam', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  session_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE',
  },
  name: { type: DataTypes.STRING(120), allowNull: false },
  created_by: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
}, {
  tableName: 'school_exams',
  timestamps: true,
  indexes: [{ fields: ['session_id'], name: 'idx_school_exam_session' }],
});
