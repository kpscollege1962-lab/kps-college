const { DataTypes } = require('sequelize');

// Library catalogue (step 30): one row per title of a campus library; its physical copies are
// library_copies (each with its own accession number). Switched off, never deleted once lent.
module.exports = (sequelize) => sequelize.define('LibraryBook', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  title: { type: DataTypes.STRING(255), allowNull: false },
  author: { type: DataTypes.STRING(200), allowNull: true },
  publisher: { type: DataTypes.STRING(200), allowNull: true },
  isbn: { type: DataTypes.STRING(30), allowNull: true },
  category: { type: DataTypes.STRING(80), allowNull: true },
  edition: { type: DataTypes.STRING(40), allowNull: true },
  publish_year: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true },
  language: { type: DataTypes.STRING(40), allowNull: true },
  shelf: { type: DataTypes.STRING(60), allowNull: true },
  price: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  notes: { type: DataTypes.TEXT, allowNull: true },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'library_books',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['campus_id', 'title'], name: 'ix_lib_book_campus_title' }],
});
