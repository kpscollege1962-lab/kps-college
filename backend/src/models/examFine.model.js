const { DataTypes } = require('sequelize');

// A fine of the examination (step 38): absent from a paper, late, duplicate admit card,
// misconduct, lost answer sheet, other. Collected into the campus cash book ("Exam fine" other
// income, reference EXF-<id>) or waived with a reason; never deleted once collected.
const KINDS = ['absent', 'late', 'admit_card', 'misconduct', 'answer_sheet', 'other'];

module.exports = (sequelize) => sequelize.define('ExamFine', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'exam_papers', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  kind: { type: DataTypes.ENUM(...KINDS), allowNull: false, defaultValue: 'other' },
  note: { type: DataTypes.STRING(255), allowNull: true },
  amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  on_fee_card: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, comment: 'Print the fine on the student\'s fee card' },
  status: { type: DataTypes.ENUM('unpaid', 'paid', 'waived'), allowNull: false, defaultValue: 'unpaid' },
  paid_on: { type: DataTypes.DATEONLY, allowNull: true },
  txn_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  received_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  waived_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  waived_at: { type: DataTypes.DATE, allowNull: true },
  waive_reason: { type: DataTypes.STRING(255), allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_fines',
  timestamps: true,
  indexes: [
    { fields: ['exam_id'], name: 'idx_exam_fine_exam' },
    { fields: ['enrollment_id'], name: 'idx_exam_fine_enrollment' },
  ],
});
module.exports.KINDS = KINDS;
