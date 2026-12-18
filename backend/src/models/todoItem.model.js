const { DataTypes } = require('sequelize');

// A person's own to-do list (Notices & requests → To do): private to the account (step 29).
module.exports = (sequelize) => sequelize.define('TodoItem', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  title: { type: DataTypes.STRING(200), allowNull: false },
  note: { type: DataTypes.TEXT, allowNull: true },
  due_date: { type: DataTypes.DATEONLY, allowNull: true },
  done_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'todo_items',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['user_id', 'done_at'], name: 'ix_todo_user' }],
});
