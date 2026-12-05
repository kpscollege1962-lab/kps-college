const { DataTypes } = require('sequelize');

// A chapter of a course PDF: a page range (start_page..end_page, 1-based). Optionally linked to a
// chapter of the subject's book (course_chapters, used by course articulation / question bank).
module.exports = (sequelize) => sequelize.define('CourseMaterialChapter', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  material_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'course_materials', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  number: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
  title: { type: DataTypes.STRING(200), allowNull: false },
  start_page: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
  end_page: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false },
  course_chapter_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'course_chapters', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'course_material_chapters',
  timestamps: true,
  indexes: [{ fields: ['material_id'], name: 'idx_material_chapter_material' }],
});
