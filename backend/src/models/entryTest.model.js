const { DataTypes } = require('sequelize');

// An admission (entry) test of a campus for a session: open (registering applicants) -> closed
// (test taken, marks entry) -> declared (result out; admissions).
module.exports = (sequelize) => sequelize.define('EntryTest', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  name: { type: DataTypes.STRING(120), allowNull: false },
  test_date: { type: DataTypes.DATEONLY, allowNull: true },
  start_time: { type: DataTypes.TIME, allowNull: true },
  venue: { type: DataTypes.STRING(120), allowNull: true },
  fee_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  pass_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 40 },
  instructions: { type: DataTypes.TEXT, allowNull: true },
  status: { type: DataTypes.ENUM('open', 'closed', 'declared'), allowNull: false, defaultValue: 'open' },
  declared_at: { type: DataTypes.DATE, allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'entry_tests',
  timestamps: true,
  indexes: [{ fields: ['campus_id', 'session_id'], name: 'idx_entry_test_campus_session' }],
});
