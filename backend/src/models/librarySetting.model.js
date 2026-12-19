const { DataTypes } = require('sequelize');

// Library rules of a campus (step 30). No row = the defaults in library/utils/rules.js.
module.exports = (sequelize) => sequelize.define('LibrarySetting', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, unique: 'uq_lib_setting_campus', references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  loan_days_student: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 14 },
  loan_days_staff: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 30 },
  max_books_student: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 2 },
  max_books_staff: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 5 },
  fine_per_day: { type: DataTypes.DECIMAL(8, 2), allowNull: false, defaultValue: 10 },
  grace_days: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  max_renewals: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 1 },
}, {
  tableName: 'library_settings',
  timestamps: true,
  personTitle: false,
});
