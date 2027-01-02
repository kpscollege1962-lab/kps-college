const { DataTypes } = require('sequelize');

// One paper of an exam: a subject for a class (all its sections), with its date, time and marks.
// pass_percent NULL = the exam's pass percentage; pass marks = that % of total_marks, rounded up (step 56).
// pass_marks: old own pass marks (no longer written; step 56 turned them into pass_percent).
module.exports = (sequelize) => sequelize.define('ExamPaper', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_groups', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  paper_date: { type: DataTypes.DATEONLY, allowNull: true },
  start_time: { type: DataTypes.TIME, allowNull: true },
  duration_minutes: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true },
  total_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: false, defaultValue: 100 },
  obj_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true }, // Objective / Oral part of the total; the rest is Subjective (step 32)
  // marks of the paper for attendance (from the daily register) and class performance; the written /
  // oral part = total - these (step 65). NULL = not used.
  attendance_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  performance_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  // written (answer sheets, a seat in the sitting plan) or oral (step 42)
  paper_mode: { type: DataTypes.ENUM('written', 'oral'), allowNull: false, defaultValue: 'written' },
  // 1 = answered ON the question paper (Nursery, KG, 1st ...): no answer sheet, each printed copy has
  // its own serial number (exam_paper_copies, step 74). Written papers only.
  answer_on_paper: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  pass_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  pass_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: true }, // own pass % (step 56)
  note: { type: DataTypes.STRING(255), allowNull: true },
  // postponement (step 37): the ORIGINAL date (kept on a second postponement), why, when
  postponed_from: { type: DataTypes.DATEONLY, allowNull: true },
  postpone_reason: { type: DataTypes.STRING(255), allowNull: true },
  postponed_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'exam_papers',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['exam_id', 'class_group_id', 'subject_id'], name: 'uq_exam_paper_class_subject' },
    { fields: ['class_group_id'], name: 'idx_exam_paper_class' },
  ],
});
