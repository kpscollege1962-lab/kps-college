const { DataTypes } = require('sequelize');

// The exam papers of a timetable subject in one class LEVEL (step 39), school-wide (both
// campuses): English in 3rd = English Textbook, English Grammar, English Oral. Each paper is a
// subject row: the subject itself, or an "Exams only" subject linked to it (parent_subject_id).
// No rows for a subject + level = one paper, the subject itself.
module.exports = (sequelize) => sequelize.define('SubjectLevelPaper', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  level: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
  paper_subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  sort_order: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'subject_level_papers',
  timestamps: true,
  indexes: [{ unique: true, fields: ['subject_id', 'level', 'paper_subject_id'], name: 'uq_subject_level_paper' }],
});
