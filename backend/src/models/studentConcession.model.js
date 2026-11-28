const { DataTypes } = require('sequelize');

// A fee concession (discount) for one student in one session: a percentage or a fixed monthly
// amount, on one fee head or on all monthly heads. Applied as a negative line on every challan
// generated while it is active. Never deleted: switched off (is_active = false) instead.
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
    type: DataTypes.ENUM('sibling', 'staff_child', 'merit', 'need', 'other'),
    allowNull: false,
  },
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
  ],
});
