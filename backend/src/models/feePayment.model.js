const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  return sequelize.define('FeePayment', {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    challan_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      references: { model: 'fee_challans', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      comment: 'Payment history must never be silently lost via cascade delete',
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    payment_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    method: {
      type: DataTypes.ENUM('cash', 'bank_transfer', 'online', 'cheque'),
      allowNull: false,
      defaultValue: 'cash',
    },
    reference_no: {
      type: DataTypes.STRING(100),
      allowNull: true,
      comment: 'Bank transaction ID, cheque number, etc.',
    },
    received_by: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    notes: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    account_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'finance_accounts', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      comment: 'Cash / bank account the money went into (a ledger row is written too)',
    },
    challan_part: {
      type: DataTypes.STRING(20),
      allowNull: true,
      comment: 'The slip of an individual print it paid: fees | facilities | fines; NULL = the whole challan (step 69)',
    },
    receipt_no: {
      type: DataTypes.STRING(30),
      allowNull: true,
      unique: 'uq_fee_payment_receipt_no',
      comment: 'Printed receipt number, RC-000123 (set right after the row is created)',
    },
    voided_at: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Set when the payment is cancelled (mistake); voided payments never count and are kept for the record',
    },
    voided_by: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'users', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    },
    void_reason: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  }, {
    tableName: 'fee_payments',
    timestamps: true,
    paranoid: false,
    indexes: [
      { fields: ['challan_id'], name: 'idx_payment_challan_id' },
    ],
  });
};