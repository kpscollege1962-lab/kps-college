const { DataTypes } = require('sequelize');

// A teacher's whiteboard: either the writing over a course PDF (material_id, one board per user
// and material) or a blank board with its own pages (material_id NULL; background plain / lined /
// grid). The drawing of each page is in lecture_board_pages.
module.exports = (sequelize) => sequelize.define('LectureBoard', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'users', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  material_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'course_materials', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'class_groups', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'subjects', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  title: { type: DataTypes.STRING(200), allowNull: false },
  background: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'plain' },
  page_count: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 1 },
}, {
  tableName: 'lecture_boards',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['user_id', 'material_id'], name: 'idx_lecture_board_user_material' }],
});
