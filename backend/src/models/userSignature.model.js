const { DataTypes } = require('sequelize');

// A signer's own signature (Principal, Controller of Examinations), drawn or uploaded in Settings.
// Kept as a PNG data URL in the database, never as a public file: it is only sent out on documents
// that person has signed (step 52).
module.exports = (sequelize) => sequelize.define('UserSignature', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  user_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'users', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  image: { type: DataTypes.TEXT('medium'), allowNull: false, comment: 'data:image/png;base64,…' },
}, {
  tableName: 'user_signatures',
  timestamps: true,
  indexes: [{ unique: true, fields: ['user_id'], name: 'uq_user_signature_user' }],
});
