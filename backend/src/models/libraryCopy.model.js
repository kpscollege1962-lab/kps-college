const { DataTypes } = require('sequelize');

// One physical copy of a library title (step 30): accession number unique per campus; status
// available | issued | lost | damaged | withdrawn (the stock record).
module.exports = (sequelize) => sequelize.define('LibraryCopy', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  book_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'library_books', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  accession_no: { type: DataTypes.STRING(30), allowNull: false },
  status: { type: DataTypes.ENUM('available', 'issued', 'lost', 'damaged', 'withdrawn'), allowNull: false, defaultValue: 'available' },
  condition_note: { type: DataTypes.STRING(255), allowNull: true },
  acquired_on: { type: DataTypes.DATEONLY, allowNull: true },
}, {
  tableName: 'library_copies',
  timestamps: true,
  personTitle: false,
  indexes: [
    { unique: true, fields: ['campus_id', 'accession_no'], name: 'uq_lib_copy_accession' },
    { fields: ['book_id'], name: 'ix_lib_copy_book' },
  ],
});
