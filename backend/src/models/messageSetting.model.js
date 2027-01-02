const { DataTypes } = require('sequelize');

// Settings of the messages (step 75), one JSON value per name: 'main' (test mode, greeting, which
// messages are on, their wording), 'daily' (last day the reminders were prepared).
module.exports = (sequelize) => sequelize.define('MessageSetting', {
  name: { type: DataTypes.STRING(40), primaryKey: true },
  value: {
    type: DataTypes.TEXT, allowNull: true,
    get() { try { return JSON.parse(this.getDataValue('value')) ?? null; } catch { return null; } },
    set(v) { this.setDataValue('value', v == null ? null : JSON.stringify(v)); },
  },
  updated_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, { tableName: 'message_settings', timestamps: true });
