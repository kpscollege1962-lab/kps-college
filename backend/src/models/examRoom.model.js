const { DataTypes } = require('sequelize');

// An examination room of a campus (step 38): rows x columns of desks, 1-3 students per desk.
// Used by the sitting plan (exam_seats). Rooms in use are switched off, never deleted.
module.exports = (sequelize) => sequelize.define('ExamRoom', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  name: { type: DataTypes.STRING(60), allowNull: false },
  rows: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 5 },
  cols: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 4 },
  seats_per_desk: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 1 },
  sort_order: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 0 },
  note: { type: DataTypes.STRING(255), allowNull: true },
  is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, {
  tableName: 'exam_rooms',
  timestamps: true,
  indexes: [{ unique: true, fields: ['campus_id', 'name'], name: 'uq_exam_room_name' }],
});
