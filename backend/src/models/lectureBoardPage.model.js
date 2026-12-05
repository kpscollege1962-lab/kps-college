const { DataTypes } = require('sequelize');

// The drawing on one page of a whiteboard: strokes as JSON text (points are 0..1 of the page
// width / height, so they fit any screen size).
module.exports = (sequelize) => sequelize.define('LectureBoardPage', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  board_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'lecture_boards', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  page_no: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
  strokes: { type: DataTypes.TEXT('long'), allowNull: false },
}, {
  tableName: 'lecture_board_pages',
  timestamps: true,
  indexes: [{ unique: true, fields: ['board_id', 'page_no'], name: 'uq_lecture_board_page' }],
});
