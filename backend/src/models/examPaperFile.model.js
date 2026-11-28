const { DataTypes } = require('sequelize');

// Files of a paper (Cloudinary): the question paper (secret: teachers who made it and the exam
// office), the answer key / marking scheme, and model papers (students see them once shared).
// Question papers start "submitted" and the exam office approves them.
module.exports = (sequelize) => sequelize.define('ExamPaperFile', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  kind: { type: DataTypes.ENUM('question', 'answer_key', 'model'), allowNull: false },
  file_url: { type: DataTypes.STRING(500), allowNull: false },
  file_public_id: { type: DataTypes.STRING(255), allowNull: false },
  file_name: { type: DataTypes.STRING(255), allowNull: true },
  note: { type: DataTypes.STRING(255), allowNull: true },
  status: { type: DataTypes.ENUM('submitted', 'approved'), allowNull: false, defaultValue: 'submitted' },
  shared_with_students: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  uploaded_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  approved_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_paper_files',
  timestamps: true,
  indexes: [{ fields: ['exam_paper_id', 'kind'], name: 'idx_exam_paper_file_kind' }],
});
