const { DataTypes } = require('sequelize');

// The school stamp of a campus (step 53), uploaded by the campus's Principal (Settings → My
// signature). A PNG data URL in the database, never a public file: copied onto a document when the
// Principal signs it and printed next to the Principal's signature.
module.exports = (sequelize) => sequelize.define('CampusStamp', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  image: { type: DataTypes.TEXT('medium'), allowNull: false, comment: 'data:image/png;base64,…' },
  updated_by: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
}, {
  tableName: 'campus_stamps',
  timestamps: true,
  indexes: [{ unique: true, fields: ['campus_id'], name: 'uq_campus_stamp_campus' }],
});
