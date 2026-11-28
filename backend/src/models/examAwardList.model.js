const { DataTypes } = require('sequelize');

const userRef = { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' };

// The award list of one paper for one section: draft while marks are entered, submitted = locked
// (only the exam office can unlock it, with a reason).
module.exports = (sequelize) => sequelize.define('ExamAwardList', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  section_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'sections', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  status: { type: DataTypes.ENUM('draft', 'submitted'), allowNull: false, defaultValue: 'draft' },
  submitted_by: userRef,
  submitted_at: { type: DataTypes.DATE, allowNull: true },
  unlocked_by: userRef,
  unlocked_at: { type: DataTypes.DATE, allowNull: true },
  unlock_reason: { type: DataTypes.STRING(255), allowNull: true },
}, {
  tableName: 'exam_award_lists',
  timestamps: true,
  indexes: [{ unique: true, fields: ['exam_paper_id', 'section_id'], name: 'uq_award_list_paper_section' }],
});
