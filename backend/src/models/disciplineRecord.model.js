const { DataTypes } = require('sequelize');

// A disciplinary record (with an optional upload: photo / PDF) on a STUDENT's or a STAFF member's
// profile (client, Dec 2026). The Chief Proctor adds them; nobody edits them; only the Super Admin
// deletes one (a wrong entry). Seen by the Chief Proctor, the office and the PRO (students only).
module.exports = (sequelize) => sequelize.define('DisciplineRecord', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  kind: { type: DataTypes.ENUM('student', 'staff'), allowNull: false },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'students', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  // the student's enrollment then (class / section shown on the record)
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'enrollments', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  incident_date: { type: DataTypes.DATEONLY, allowNull: false },
  category: { type: DataTypes.STRING(40), allowNull: false },
  title: { type: DataTypes.STRING(200), allowNull: false },
  details: { type: DataTypes.TEXT, allowNull: true },
  action_taken: { type: DataTypes.STRING(300), allowNull: true },
  // the rule that was broken (optional)
  rule_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'discipline_rules', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  file_url: { type: DataTypes.STRING(500), allowNull: true },
  file_public_id: { type: DataTypes.STRING(300), allowNull: true },
  file_name: { type: DataTypes.STRING(200), allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'discipline_records',
  timestamps: true,
  indexes: [
    { fields: ['campus_id', 'kind', 'incident_date'], name: 'ix_discipline_record_campus' },
    { fields: ['student_id'], name: 'ix_discipline_record_student' },
    { fields: ['staff_id'], name: 'ix_discipline_record_staff' },
  ],
});
