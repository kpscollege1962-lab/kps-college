const { DataTypes } = require('sequelize');

// Paper making is the exam office's (step 38): a teacher makes question papers only when the
// exam office opens it to them here, for every exam of the campus (exam_id NULL) or one exam.
// They still work only on the subjects + class levels they teach (timetable).
module.exports = (sequelize) => sequelize.define('ExamPaperMaker', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'staff', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  granted_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_paper_makers',
  timestamps: true,
  indexes: [{ fields: ['campus_id', 'staff_id'], name: 'idx_paper_maker_staff' }],
});
