const { DataTypes } = require('sequelize');

// Course articulation: what one exam paper covers (chapters from the chapter list + details such
// as topics / pages). The subject teacher writes it, the exam office approves it; approved
// syllabi are shown to students with the date sheet.
module.exports = (sequelize) => sequelize.define('ExamSyllabus', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  chapter_ids: { type: DataTypes.JSON, allowNull: true },
  details: { type: DataTypes.TEXT, allowNull: true },
  status: { type: DataTypes.ENUM('draft', 'submitted', 'approved'), allowNull: false, defaultValue: 'draft' },
  return_note: { type: DataTypes.STRING(255), allowNull: true },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  submitted_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  submitted_at: { type: DataTypes.DATE, allowNull: true },
  approved_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  approved_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'exam_syllabi',
  timestamps: true,
  indexes: [{ unique: true, fields: ['exam_paper_id'], name: 'uq_syllabus_paper' }],
});
