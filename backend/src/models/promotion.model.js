const { DataTypes } = require('sequelize');

// Promotion to the next session (step 60): one row per enrollment promoted FROM, made by "Promote
// students" after the final exam's result. outcome: promoted (enrolled in the next class of the next
// session), stayed (failed: enrolled in the same class of the next session), passed_out (last class:
// the old enrollment is marked passed_out). A student without a result has no row: still waiting.
// changed_*: a student who stayed was moved up later (re-exam passed / father's affidavit / other).
module.exports = (sequelize) => sequelize.define('Promotion', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  from_session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  to_session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  from_enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: 'uq_promotion_from' },
  to_enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  percent: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  policy_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
  outcome: { type: DataTypes.ENUM('promoted', 'stayed', 'passed_out'), allowNull: false },
  changed_reason: { type: DataTypes.ENUM('re_exam', 'affidavit', 'other'), allowNull: true },
  changed_note: { type: DataTypes.STRING(300), allowNull: true },
  changed_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  changed_at: { type: DataTypes.DATE, allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
}, { tableName: 'promotions', timestamps: true });
