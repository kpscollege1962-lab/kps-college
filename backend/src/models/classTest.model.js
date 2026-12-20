const { DataTypes } = require('sequelize');

// A class test or quiz a teacher schedules for a class + section and a subject they teach (step 38):
// a temporary arrangement outside the exam date sheet. Students see it in My exams; the teacher
// may enter marks (class_test_marks). Cancelled tests are kept (status cancelled + reason).
module.exports = (sequelize) => sequelize.define('ClassTest', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  section_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'sections', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  kind: { type: DataTypes.ENUM('test', 'quiz'), allowNull: false, defaultValue: 'test' },
  title: { type: DataTypes.STRING(150), allowNull: false },
  topic: { type: DataTypes.TEXT, allowNull: true },
  test_date: { type: DataTypes.DATEONLY, allowNull: false },
  start_time: { type: DataTypes.TIME, allowNull: true },
  duration_minutes: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true },
  total_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  status: { type: DataTypes.ENUM('scheduled', 'cancelled'), allowNull: false, defaultValue: 'scheduled' },
  cancel_reason: { type: DataTypes.STRING(255), allowNull: true },
  notice_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'class_tests',
  timestamps: true,
  indexes: [
    { fields: ['campus_id', 'test_date'], name: 'idx_class_test_campus_date' },
    { fields: ['class_group_id', 'section_id', 'test_date'], name: 'idx_class_test_section_date' },
  ],
});
