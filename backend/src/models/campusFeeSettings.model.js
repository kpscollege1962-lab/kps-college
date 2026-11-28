const { DataTypes } = require('sequelize');

// Fee settings of one campus: the late fine and what the printed challan shows (bank details, note).
module.exports = (sequelize) => sequelize.define('CampusFeeSettings', {
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    primaryKey: true,
    autoIncrement: true,
  },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    unique: 'uq_campus_fee_settings_campus',
    references: { model: 'campuses', key: 'id' },
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  },
  late_fine_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0,
    comment: 'Fixed fine added once to a challan paid (or carried forward) after its due date + grace days; 0 = no fine',
  },
  fine_grace_days: {
    type: DataTypes.TINYINT.UNSIGNED,
    allowNull: false,
    defaultValue: 0,
  },
  bank_name: { type: DataTypes.STRING(120), allowNull: true },
  bank_account_title: { type: DataTypes.STRING(150), allowNull: true },
  bank_account_no: { type: DataTypes.STRING(60), allowNull: true },
  challan_note: {
    type: DataTypes.STRING(500),
    allowNull: true,
    comment: 'Printed at the bottom of every challan',
  },
}, {
  tableName: 'campus_fee_settings',
  timestamps: true,
});
