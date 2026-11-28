const { DataTypes } = require('sequelize');

// A child applying for admission through an entry test. decision: pending | admitted | waiting |
// rejected. "Admit" creates the Student + Enrollment (admitted_student_id) so nothing is typed twice.
module.exports = (sequelize) => sequelize.define('EntryTestApplicant', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  entry_test_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'entry_tests', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  form_no: { type: DataTypes.STRING(20), allowNull: false },
  roll_no: { type: DataTypes.STRING(20), allowNull: true },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'class_groups', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  full_name: { type: DataTypes.STRING(150), allowNull: false },
  father_name: { type: DataTypes.STRING(150), allowNull: true },
  gender: { type: DataTypes.ENUM('male', 'female'), allowNull: true },
  date_of_birth: { type: DataTypes.DATEONLY, allowNull: true },
  b_form_no: { type: DataTypes.STRING(20), allowNull: true },
  father_cnic: { type: DataTypes.STRING(20), allowNull: true },
  phone: { type: DataTypes.STRING(30), allowNull: true },
  address: { type: DataTypes.STRING(255), allowNull: true },
  previous_school: { type: DataTypes.STRING(150), allowNull: true },
  previous_class: { type: DataTypes.STRING(50), allowNull: true },
  photo_url: { type: DataTypes.STRING(500), allowNull: true },
  photo_public_id: { type: DataTypes.STRING(255), allowNull: true },
  absent: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  decision: { type: DataTypes.ENUM('pending', 'admitted', 'waiting', 'rejected'), allowNull: false, defaultValue: 'pending' },
  decision_note: { type: DataTypes.STRING(255), allowNull: true },
  admitted_student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'students', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  admitted_at: { type: DataTypes.DATE, allowNull: true },
  admitted_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  fee_paid_at: { type: DataTypes.DATE, allowNull: true },
  fee_txn_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  fee_received_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  remarks: { type: DataTypes.STRING(255), allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'entry_test_applicants',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['entry_test_id', 'form_no'], name: 'uq_applicant_form_no' },
    { fields: ['entry_test_id', 'class_group_id'], name: 'idx_applicant_class' },
  ],
});
