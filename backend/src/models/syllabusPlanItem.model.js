const { DataTypes } = require('sequelize');

// One row of a syllabus plan: a chapter of the book (course_chapters) or a typed topic, the months
// it is planned for (start_date .. end_date) and when it was finished (done_on).
module.exports = (sequelize) => sequelize.define('SyllabusPlanItem', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  plan_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'syllabus_plans', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  sort: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  course_chapter_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'course_chapters', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  title: { type: DataTypes.STRING(200), allowNull: false },
  details: { type: DataTypes.TEXT, allowNull: true },
  start_date: { type: DataTypes.DATEONLY, allowNull: true },
  end_date: { type: DataTypes.DATEONLY, allowNull: true },
  done_on: { type: DataTypes.DATEONLY, allowNull: true },
  done_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'syllabus_plan_items',
  timestamps: true,
  personTitle: false,
  indexes: [{ fields: ['plan_id', 'sort'], name: 'idx_syllabus_item_plan' }],
});
