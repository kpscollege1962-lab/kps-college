const { DataTypes } = require('sequelize');

// Who does NOT sit a scheduled exam (step 38): a whole class (class_group_id), one section
// (class_group_id + section_id) or one student (enrollment_id), with the reason. Excluded
// students get no roll number, admit card, award list row or result. Changed any time before
// the result is published (removing a row brings them back; their marks are never deleted).
module.exports = (sequelize) => sequelize.define('ExamExclusion', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  section_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'sections', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  reason: { type: DataTypes.STRING(255), allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_exclusions',
  timestamps: true,
  indexes: [{ fields: ['exam_id'], name: 'idx_exam_exclusion_exam' }],
});
