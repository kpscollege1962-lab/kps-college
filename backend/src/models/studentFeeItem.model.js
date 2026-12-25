const { DataTypes } = require('sequelize');

// A student's own amount for one fee head in a session (Fees → Student fees), e.g. a different
// Transport charge per route. Challans use it instead of the class / section amount; 0 = this head
// is not charged to the student. A head the class does not have (transport only for some
// students) is charged to the students who have their own amount. No row = the class amount.
module.exports = (sequelize) => sequelize.define('StudentFeeItem', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE',
  },
  session_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE',
  },
  enrollment_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  fee_head_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'fee_heads', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2), allowNull: false,
    comment: '0 = this fee head is not charged to the student',
  },
  note: { type: DataTypes.STRING(120), allowNull: true },
  charged_challan_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'fee_challans', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
    comment: 'one-time fee head: the challan that charged this amount (NULL = still to be charged; step 55)',
  },
  updated_by: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
}, {
  tableName: 'student_fee_items',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['enrollment_id', 'fee_head_id'], name: 'uq_student_fee_item' },
    { fields: ['campus_id', 'session_id', 'fee_head_id'], name: 'idx_student_fee_item_head' },
  ],
});
