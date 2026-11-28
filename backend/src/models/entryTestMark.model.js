const { DataTypes } = require('sequelize');

// An applicant's marks in one entry test paper.
module.exports = (sequelize) => sequelize.define('EntryTestMark', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  applicant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'entry_test_applicants', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  entry_test_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'entry_test_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  entered_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'entry_test_marks',
  timestamps: true,
  indexes: [{ unique: true, fields: ['applicant_id', 'entry_test_paper_id'], name: 'uq_entry_mark' }],
});
