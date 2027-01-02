const { DataTypes } = require('sequelize');

// A printed copy of a question paper that is answered ON the paper (exam_papers.answer_on_paper,
// step 74). serial_no = "Q" + the row's id (Q00121), printed on every page with a small code; a
// number is never used twice, also not after unused copies are deleted. pages = printed pages of
// this copy. The student of a copy = exam_marks.answer_sheet_no (no name is stored here).
module.exports = (sequelize) => sequelize.define('ExamPaperCopy', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  question_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_question_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  serial_no: { type: DataTypes.STRING(20), allowNull: true },
  pages: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
  made_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_paper_copies',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['serial_no'], name: 'uq_paper_copy_serial' },
    { fields: ['exam_paper_id'], name: 'idx_paper_copy_paper' },
    { fields: ['question_paper_id'], name: 'idx_paper_copy_set' },
  ],
});
