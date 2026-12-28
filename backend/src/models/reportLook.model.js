const { DataTypes } = require('sequelize');

// The print / export window's default look of one report, for everyone (27 Dec 2026, client:
// "footer and headers can be made flexible for selection at the time of report printing or pre
// affiliated to specific reports"): header picture, footer, paper, size … per report (the page's
// address, e.g. /portal/fees/defaulters). Set by the Super Admin / School Admin; anyone may still
// change it for one print.
module.exports = (sequelize) => sequelize.define('ReportLook', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  report_key: { type: DataTypes.STRING(160), allowNull: false, unique: 'uq_report_look_key' },
  settings: {
    type: DataTypes.TEXT,
    allowNull: false,
    get() {
      try { return JSON.parse(this.getDataValue('settings') || '{}'); } catch { return {}; }
    },
    set(v) { this.setDataValue('settings', JSON.stringify(v ?? {})); },
  },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'report_looks',
  timestamps: true,
  personTitle: false,
});
