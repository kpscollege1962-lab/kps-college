const { DataTypes } = require('sequelize');

// A question paper built in the system for one exam paper (set A, B ...). sections JSON:
// [{ key, title, instructions, type, attempt, questions: [{ questionId, type, text, options,
//   correctOption, answer, imageUrl, marks, space }] }] — question content is copied in (a snapshot),
// so later edits to the bank never change a paper. draft -> submitted -> approved (locked).
// space { kind, rows } = room to write the answer on the paper itself (step 74; none = automatic).
module.exports = (sequelize) => sequelize.define('ExamQuestionPaper', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  set_label: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'A' },
  instructions: { type: DataTypes.TEXT, allowNull: true },
  // together = one paper (no name / roll no lines); separate = objective and subjective on their
  // own pages, each with name / roll no lines. Added by scripts/addStep12.js.
  layout: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'together' },
  // letters of a paper answered on the paper: normal | large | xlarge; NULL = by the class (step 74)
  text_size: { type: DataTypes.STRING(10), allowNull: true },
  sections: { type: DataTypes.JSON, allowNull: true },
  total_marks: { type: DataTypes.DECIMAL(7, 2), allowNull: false, defaultValue: 0 },
  status: { type: DataTypes.ENUM('draft', 'submitted', 'approved'), allowNull: false, defaultValue: 'draft' },
  return_note: { type: DataTypes.STRING(255), allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  submitted_at: { type: DataTypes.DATE, allowNull: true },
  approved_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  approved_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'exam_question_papers',
  timestamps: true,
  indexes: [{ unique: true, fields: ['exam_paper_id', 'set_label'], name: 'uq_question_paper_set' }],
});
