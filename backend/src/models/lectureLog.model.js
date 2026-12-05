const { DataTypes } = require('sequelize');

// What was taught: a teacher records the lecture (class + section, subject, date, the course and
// chapter / pages covered, topic). The office sees teaching progress class / subject / teacher-wise.
module.exports = (sequelize) => sequelize.define('LectureLog', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  section_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'sections', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  material_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'course_materials', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  chapter_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'course_material_chapters', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  taught_on: { type: DataTypes.DATEONLY, allowNull: false },
  pages: { type: DataTypes.STRING(60), allowNull: true },
  topic: { type: DataTypes.STRING(255), allowNull: true },
  notes: { type: DataTypes.TEXT, allowNull: true },
}, {
  tableName: 'lecture_logs',
  timestamps: true,
  indexes: [
    { fields: ['campus_id', 'session_id', 'taught_on'], name: 'idx_lecture_log_campus_date' },
    { fields: ['staff_id'], name: 'idx_lecture_log_staff' },
  ],
});
