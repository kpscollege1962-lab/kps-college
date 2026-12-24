const { DataTypes } = require('sequelize');

// A fee concession (discount) for one STUDENT: a percentage or a fixed monthly amount, on one fee
// head or on all monthly heads. Applied as a negative line on challans generated while it is active.
// permanent = sibling concession (needs a brother / sister with the same father CNIC + name), stays
// from session to session; temporary = given by hand for the months from_month..to_month (medical
// leave...). campus / session / enrollment = where it was given. Never deleted: switched off.
module.exports = (sequelize) => sequelize.define('StudentConcession', {
  id: {
    type: DataTypes.INTEGER.UNSIGNED,
    primaryKey: true,
    autoIncrement: true,
  },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'campuses', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  session_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'academic_sessions', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  enrollment_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'enrollments', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    comment: 'The enrollment it was given on (the concession follows student_id)',
  },
  student_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: false,
    references: { model: 'students', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
  },
  fee_head_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'fee_heads', key: 'id' },
    onDelete: 'RESTRICT',
    onUpdate: 'CASCADE',
    comment: 'NULL = every monthly head of the "fees" category (tuition etc.)',
  },
  kind: {
    type: DataTypes.ENUM('sibling', 'staff_child', 'merit', 'need', 'medical', 'other'),
    allowNull: false,
  },
  duration: {
    type: DataTypes.ENUM('permanent', 'temporary'),
    allowNull: false,
    defaultValue: 'permanent',
  },
  from_month: { type: DataTypes.DATEONLY, allowNull: true, comment: 'Temporary: first day of the first month' },
  to_month: { type: DataTypes.DATEONLY, allowNull: true, comment: 'Temporary: first day of the last month' },
  mode: {
    type: DataTypes.ENUM('percent', 'fixed'),
    allowNull: false,
    comment: 'percent of the head amount, or a fixed amount off per challan (never more than the head amount)',
  },
  value: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
  },
  note: { type: DataTypes.STRING(255), allowNull: true },
  approved_by_user_id: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    references: { model: 'users', key: 'id' },
    onDelete: 'SET NULL',
    onUpdate: 'CASCADE',
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
  },
}, {
  tableName: 'student_concessions',
  timestamps: true,
  indexes: [
    { fields: ['campus_id', 'session_id'], name: 'idx_concession_campus_session' },
    { fields: ['enrollment_id'], name: 'idx_concession_enrollment' },
    { fields: ['student_id'], name: 'idx_concession_student' },
  ],
});
