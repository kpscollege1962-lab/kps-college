const { DataTypes } = require('sequelize');

// A student's marks in one paper. attendance absent = 0 marks (fails the paper); exempt = the
// paper does not count for this student (left out of their total).
module.exports = (sequelize) => sequelize.define('ExamMark', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  attendance: { type: DataTypes.ENUM('present', 'absent', 'exempt'), allowNull: false, defaultValue: 'present' },
  marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  obj_obtained: { type: DataTypes.DECIMAL(6, 2), allowNull: true }, // the two parts (step 32); marks = their sum
  subj_obtained: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  remarks: { type: DataTypes.STRING(255), allowNull: true },
  // The student's checked answer sheet (photo / PDF on Cloudinary). Added by
  // scripts/addSiblingsAndAnswerSheets.js.
  answer_sheet_no: { type: DataTypes.STRING(30), allowNull: true }, // written on the answer sheet (addStep11.js)
  answer_sheet_url: { type: DataTypes.STRING(500), allowNull: true },
  answer_sheet_public_id: { type: DataTypes.STRING(255), allowNull: true },
  answer_sheet_name: { type: DataTypes.STRING(255), allowNull: true },
  entered_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_marks',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['exam_paper_id', 'enrollment_id'], name: 'uq_exam_mark_paper_enrollment' },
    { fields: ['enrollment_id'], name: 'idx_exam_mark_enrollment' },
  ],
});
