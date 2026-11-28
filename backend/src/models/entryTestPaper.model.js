const { DataTypes } = require('sequelize');

// A subject tested for one class in an entry test. pass_marks NULL = the test's pass % (rounded up).
module.exports = (sequelize) => sequelize.define('EntryTestPaper', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  entry_test_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'entry_tests', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_groups', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  total_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: false, defaultValue: 50 },
  pass_marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
}, {
  tableName: 'entry_test_papers',
  timestamps: true,
  indexes: [{ unique: true, fields: ['entry_test_id', 'class_group_id', 'subject_id'], name: 'uq_entry_paper' }],
});
