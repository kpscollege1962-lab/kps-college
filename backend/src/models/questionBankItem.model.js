const { DataTypes } = require('sequelize');

// The question bank: questions of a subject at a class level (optionally a chapter), shared by
// both campuses. mcq: options [{ text }] + correct_option (index); true_false: correct_option
// 0 = True, 1 = False; fill_blank / short / long: answer = the key / model answer.
module.exports = (sequelize) => sequelize.define('QuestionBankItem', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  class_level: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  chapter_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'course_chapters', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  // matching: options = [{ left, right }] in the right order (printed with column B shuffled)
  type: { type: DataTypes.ENUM('mcq', 'true_false', 'fill_blank', 'matching', 'short', 'long'), allowNull: false },
  // SLO-based (student learning outcome) or from a book exercise; NULL = written before it was asked (step 26)
  source: { type: DataTypes.ENUM('slo', 'exercise'), allowNull: true },
  source_ref: { type: DataTypes.STRING(200), allowNull: true, comment: 'The SLO (e.g. SLO 3.2) or the exercise (e.g. Ex 4.1 Q 5)' },
  text: { type: DataTypes.TEXT, allowNull: false },
  options: { type: DataTypes.JSON, allowNull: true },
  correct_option: { type: DataTypes.TINYINT.UNSIGNED, allowNull: true },
  answer: { type: DataTypes.TEXT, allowNull: true },
  marks: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 1 },
  difficulty: { type: DataTypes.ENUM('easy', 'medium', 'hard'), allowNull: false, defaultValue: 'medium' },
  image_url: { type: DataTypes.STRING(500), allowNull: true },
  image_public_id: { type: DataTypes.STRING(255), allowNull: true },
  times_used: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'question_bank',
  timestamps: true,
  indexes: [
    { fields: ['subject_id', 'class_level'], name: 'idx_qb_subject_level' },
    { fields: ['chapter_id'], name: 'idx_qb_chapter' },
  ],
});
