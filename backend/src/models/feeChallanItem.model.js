const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  return sequelize.define('FeeChallanItem', {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    challan_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      references: { model: 'fee_challans', key: 'id' },
      onDelete: 'CASCADE',
      onUpdate: 'CASCADE',
      comment: 'Line items are meaningless without their parent challan',
    },
    fee_head_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'fee_heads', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      comment: 'The fee head charged (kind fee) or discounted (kind concession on one head); NULL for arrears / fine',
    },
    kind: {
      type: DataTypes.ENUM('fee', 'concession', 'arrears', 'fine'),
      allowNull: false,
      defaultValue: 'fee',
      comment: 'fee = charge; concession = discount (negative amount); arrears = unpaid balance carried from an earlier challan; fine = late fee',
    },
    label: {
      type: DataTypes.STRING(150),
      allowNull: true,
      comment: 'Line text for concession / arrears / fine, e.g. "Concession: Sibling (10%)", "Arrears: Oct 2026"',
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      comment: 'Negative for a concession',
    },
  }, {
    tableName: 'fee_challan_items',
    timestamps: true,
    paranoid: false,
    indexes: [
      { fields: ['challan_id'], name: 'idx_challan_item_challan_id' },
    ],
  });
};