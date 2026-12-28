const { DataTypes } = require('sequelize');

// Activity log (27 Dec 2026, client: "reports / activities on the basis of the role and user should
// be supervised critically"): one row per request that changes something (add / edit / delete /
// payment / sign-in ...), with who (account, name, roles at that moment), campus, when, the
// address called, the answer (status) and the changes made in the database (old → new per field).
// Written by utils/activityLog.js; never by hand; never changed.
module.exports = (sequelize) => sequelize.define('ActivityLog', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  username: { type: DataTypes.STRING(120), allowNull: true },
  user_name: { type: DataTypes.STRING(160), allowNull: true },
  roles: { type: DataTypes.STRING(300), allowNull: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  method: { type: DataTypes.STRING(8), allowNull: false },
  path: { type: DataTypes.STRING(400), allowNull: false },
  route: { type: DataTypes.STRING(240), allowNull: true },
  module: { type: DataTypes.STRING(60), allowNull: true },
  status: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true },
  message: { type: DataTypes.STRING(300), allowNull: true },
  ip: { type: DataTypes.STRING(64), allowNull: true },
  user_agent: { type: DataTypes.STRING(240), allowNull: true },
  duration_ms: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  change_count: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  // [{ table, model, id, op create|update|delete|bulk-update|bulk-delete|bulk-create, fields {name: [old, new]}, where }]
  changes: {
    type: DataTypes.TEXT('long'),
    allowNull: true,
    get() {
      const raw = this.getDataValue('changes');
      if (!raw) return [];
      try { return JSON.parse(raw); } catch { return []; }
    },
    set(v) { this.setDataValue('changes', v?.length ? JSON.stringify(v) : null); },
  },
  created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
}, {
  tableName: 'activity_logs',
  timestamps: false,
  personTitle: false,
  indexes: [
    { fields: ['created_at'], name: 'ix_activity_time' },
    { fields: ['user_id', 'created_at'], name: 'ix_activity_user' },
    { fields: ['campus_id', 'created_at'], name: 'ix_activity_campus' },
    { fields: ['module', 'created_at'], name: 'ix_activity_module' },
  ],
});
