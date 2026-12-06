const { DataTypes } = require('sequelize');
const { json } = require('./cardTemplate.model');

// Cards & certificates → one issue: a template given to a group of students or staff at a campus.
// design = a COPY of the template's design at the time of issue (later template edits never change
// issued cards; "Re-issue" takes the template's current design and the people's current details).
// Withdrawn = no longer valid (the QR check says so); rows are never deleted.
module.exports = (sequelize) => sequelize.define('CardIssue', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  template_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'card_templates', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  title: { type: DataTypes.STRING(150), allowNull: false },
  kind: { type: DataTypes.ENUM('id_card', 'certificate', 'other'), allowNull: false, defaultValue: 'other' },
  audience: { type: DataTypes.ENUM('student', 'staff'), allowNull: false },
  design: json('design'),
  issue_date: { type: DataTypes.DATEONLY, allowNull: false },
  valid_until: { type: DataTypes.DATEONLY, allowNull: true },
  status: { type: DataTypes.ENUM('issued', 'withdrawn'), allowNull: false, defaultValue: 'issued' },
  issued_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  withdrawn_at: { type: DataTypes.DATE, allowNull: true },
  withdrawn_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  withdrawn_reason: { type: DataTypes.STRING(255), allowNull: true },
}, {
  tableName: 'card_issues',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['campus_id', 'issue_date'], name: 'idx_card_issue_campus_date' }],
});
