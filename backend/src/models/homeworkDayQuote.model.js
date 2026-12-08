const { DataTypes } = require('sequelize');

// The quote printed on every assignment sheet (proforma) of one day, for both campuses.
// Given automatically in the order of constants/sheetQuotes.js (odd numbers first, then even)
// the first time a sheet of today or a later day is opened; the office may change it.
module.exports = (sequelize) => sequelize.define('HomeworkDayQuote', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  quote_date: { type: DataTypes.DATEONLY, allowNull: false },
  quote: { type: DataTypes.TEXT, allowNull: false, comment: "'' = print no quote" },
  quote_no: {
    type: DataTypes.TINYINT.UNSIGNED, allowNull: true,
    comment: 'number in the quote list; NULL = typed by the office',
  },
  set_by_user_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
    comment: 'NULL = given automatically',
  },
}, {
  tableName: 'homework_day_quotes',
  timestamps: true,
  indexes: [{ unique: true, fields: ['quote_date'], name: 'uq_homework_day_quote_date' }],
});
