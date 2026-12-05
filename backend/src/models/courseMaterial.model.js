const { DataTypes } = require('sequelize');

// Lecture → Course content: a PDF (book / notes) for one class (all its sections) and subject,
// uploaded by a teacher of that subject (or the office). Split into chapters by page ranges
// (course_material_chapters). Presented on the whiteboard; students of the class read it when
// `visible_to_students`. Soft deleted (paranoid): the file is kept until a permanent delete.
module.exports = (sequelize) => sequelize.define('CourseMaterial', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  subject_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'subjects', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE', comment: 'The teacher it belongs to (NULL = uploaded by the office)' },
  uploaded_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  title: { type: DataTypes.STRING(200), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  file_url: { type: DataTypes.STRING(500), allowNull: false },
  file_public_id: { type: DataTypes.STRING(255), allowNull: true },
  file_name: { type: DataTypes.STRING(255), allowNull: true },
  file_size: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  page_count: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: true },
  visible_to_students: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  deleted_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'course_materials',
  timestamps: true,
  paranoid: true,
  personTitle: false,
  indexes: [
    { fields: ['campus_id', 'session_id', 'class_group_id', 'subject_id'], name: 'idx_course_material_class_subject' },
    { fields: ['staff_id'], name: 'idx_course_material_staff' },
  ],
});
