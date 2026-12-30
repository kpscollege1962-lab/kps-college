const { DataTypes } = require('sequelize');

module.exports = (sequelize) => {
  return sequelize.define('FeeChallan', {
    id: {
      type: DataTypes.INTEGER.UNSIGNED,
      primaryKey: true,
      autoIncrement: true,
    },
    enrollment_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      references: { model: 'enrollments', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
    },
    campus_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      references: { model: 'campuses', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      comment: 'Denormalized from enrollment at creation time for fast reporting/filtering without joins',
    },
    session_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      references: { model: 'academic_sessions', key: 'id' },
      onDelete: 'RESTRICT',
      onUpdate: 'CASCADE',
      comment: 'Denormalized from enrollment at creation time',
    },
    challan_no: {
      type: DataTypes.STRING(30),
      allowNull: true,
      unique: 'uq_challan_no',
      comment: 'Printed challan number, CH-000123 (set right after the row is created)',
    },
    month: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      validate: { min: 1, max: 12 },
    },
    year: {
      type: DataTypes.SMALLINT.UNSIGNED,
      allowNull: false,
    },
    // step 67: '' = the main fee challan; else the group of a separate challan (Transport …)
    challan_group: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: '',
    },
    due_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    total_amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
    },
    paid_amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false,
      defaultValue: 0,
    },
    // Siblings put on one family challan for the month share this number (FM-000123); NULL =
    // a separate challan. Added by scripts/addSiblingsAndAnswerSheets.js.
    family_no: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('unpaid', 'partial', 'paid', 'overdue', 'cancelled', 'carried'),
      allowNull: false,
      defaultValue: 'unpaid',
      comment: 'carried = its unpaid balance moved into a later challan as arrears (pay that one); overdue is computed, not stored',
    },
    carried_to_challan_id: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: true,
      references: { model: 'fee_challans', key: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
      comment: 'The later challan that took over this one\'s unpaid balance',
    },
    fine_waived: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: 'An admin waived the late fine: it is never added to this challan',
    },
    // The bank account(s) printed on this challan (where parents deposit), copied when the
    // challan was generated so a reprint always shows the same account. NULL = older challan
    // (prints the campus's current challan bank). [] = no bank printed.
    bank_accounts: {
      type: DataTypes.TEXT,
      allowNull: true,
      get() {
        const v = this.getDataValue('bank_accounts');
        if (v == null || v === '') return null;
        try { const a = JSON.parse(v); return Array.isArray(a) ? a : null; } catch { return null; }
      },
      set(v) { this.setDataValue('bank_accounts', v == null ? null : JSON.stringify(v)); },
    },
  }, {
    tableName: 'fee_challans',
    timestamps: true,
    paranoid: false,
    indexes: [
      { fields: ['campus_id'], name: 'idx_challan_campus_id' },
      { fields: ['session_id'], name: 'idx_challan_session_id' },
      { fields: ['enrollment_id'], name: 'idx_challan_enrollment_id' },
      { fields: ['status'], name: 'idx_challan_status' },
      {
        unique: true,
        fields: ['enrollment_id', 'session_id', 'month', 'year', 'challan_group'],
        name: 'uq_challan_enrollment_period',
        comment: 'One challan per enrollment, month and group (step 67), safe to re-run generation',
      },
    ],
  });
};