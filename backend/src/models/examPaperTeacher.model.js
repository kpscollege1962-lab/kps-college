const { DataTypes } = require('sequelize');

// Who enters the marks of an exam paper (subject) in one section (step 39), set on Examination →
// Subject papers. staff_id = the appointed teacher; NULL = the exam office. No row = the
// subject's own timetable teacher of that section. Sections belong to one session, so an
// appointment holds for that session only.
module.exports = (sequelize) => sequelize.define('ExamPaperTeacher', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  section_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'sections', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  set_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_paper_teachers',
  timestamps: true,
  indexes: [{ unique: true, fields: ['section_id', 'subject_id'], name: 'uq_exam_paper_teacher' }],
});
