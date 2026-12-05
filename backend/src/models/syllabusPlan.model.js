const { DataTypes } = require('sequelize');

// Lecture → Syllabus: the yearly plan of one class + subject in a session (which chapters are
// taught in which months). The teacher writes and submits it, the office approves it (or sends it
// back with a note). Progress comes from the lecture record and the items' "done" ticks.
module.exports = (sequelize) => sequelize.define('SyllabusPlan', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  status: { type: DataTypes.ENUM('draft', 'submitted', 'approved'), allowNull: false, defaultValue: 'draft' },
  office_note: { type: DataTypes.TEXT, allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  submitted_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  submitted_at: { type: DataTypes.DATE, allowNull: true },
  approved_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  approved_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'syllabus_plans',
  timestamps: true,
  personTitle: false,
  indexes: [
    { unique: true, fields: ['campus_id', 'session_id', 'class_group_id', 'subject_id'], name: 'uq_syllabus_plan_pair' },
  ],
});
