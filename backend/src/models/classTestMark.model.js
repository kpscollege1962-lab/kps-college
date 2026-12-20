const { DataTypes } = require('sequelize');

// A student's marks in a class test / quiz (step 38). absent = no marks.
module.exports = (sequelize) => sequelize.define('ClassTestMark', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  class_test_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_tests', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  attendance: { type: DataTypes.ENUM('present', 'absent'), allowNull: false, defaultValue: 'present' },
  marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  remarks: { type: DataTypes.STRING(255), allowNull: true },
  entered_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'class_test_marks',
  timestamps: true,
  indexes: [{ unique: true, fields: ['class_test_id', 'enrollment_id'], name: 'uq_class_test_mark' }],
});
