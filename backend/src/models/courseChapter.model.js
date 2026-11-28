const { DataTypes } = require('sequelize');

// A chapter of a subject's book at one class level (ClassGroup.level), school-wide and kept from
// session to session. Used by course articulation (exam syllabus) and the question bank.
module.exports = (sequelize) => sequelize.define('CourseChapter', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  class_level: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  number: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
  title: { type: DataTypes.STRING(200), allowNull: false },
  topics: { type: DataTypes.TEXT, allowNull: true },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'course_chapters',
  timestamps: true,
  indexes: [{ fields: ['subject_id', 'class_level'], name: 'idx_chapter_subject_level' }],
});
