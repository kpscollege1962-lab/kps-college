const { DataTypes } = require('sequelize');

// Issuing the DMCs of a class of an exam (step 54). Once every line is signed (the form master of
// each section + the Controller of Examinations), the Controller clicks Issue (pending); the Campus
// Admin, the Principal or the Super Admin approves (issued: students see their result and DMC, the
// DMCs get their QR check numbers) or sends it back (returned, note). Withdrawn = taken back after
// issue (or the results were unpublished). One row per exam + class, updated in place.
module.exports = (sequelize) => sequelize.define('DmcIssue', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  exam_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  class_group_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  status: { type: DataTypes.ENUM('pending', 'issued', 'returned', 'withdrawn'), allowNull: false, defaultValue: 'pending' },
  requested_by: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
  requested_at: { type: DataTypes.DATE, allowNull: true },
  decided_by: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
  decided_at: { type: DataTypes.DATE, allowNull: true },
  // why it was sent back / withdrawn
  note: { type: DataTypes.STRING(300), allowNull: true },
}, {
  tableName: 'dmc_issues',
  timestamps: true,
  indexes: [{ unique: true, fields: ['exam_id', 'class_group_id'], name: 'uq_dmc_issue_class' }],
});
