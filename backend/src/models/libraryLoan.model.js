const { DataTypes } = require('sequelize');

// A copy lent to a student or a staff member (step 30): issued / due / returned, renewals, and the
// fine (late return, lost or damaged copy): none | unpaid | paid (into the cash book) | waived.
module.exports = (sequelize) => sequelize.define('LibraryLoan', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  copy_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'library_copies', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  book_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'library_books', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  borrower_type: { type: DataTypes.ENUM('student', 'staff'), allowNull: false },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'students', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  issued_on: { type: DataTypes.DATEONLY, allowNull: false },
  due_on: { type: DataTypes.DATEONLY, allowNull: false },
  returned_on: { type: DataTypes.DATEONLY, allowNull: true },
  renewals: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  issued_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  returned_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  return_condition: { type: DataTypes.ENUM('ok', 'damaged', 'lost'), allowNull: true },
  fine_amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false, defaultValue: 0 },
  fine_reason: { type: DataTypes.STRING(120), allowNull: true },
  fine_status: { type: DataTypes.ENUM('none', 'unpaid', 'paid', 'waived'), allowNull: false, defaultValue: 'none' },
  fine_paid_on: { type: DataTypes.DATEONLY, allowNull: true },
  fine_txn_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  fine_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  waive_reason: { type: DataTypes.STRING(255), allowNull: true },
  notes: { type: DataTypes.STRING(255), allowNull: true },
}, {
  tableName: 'library_loans',
  timestamps: true,
  personTitle: false,
  indexes: [
    { fields: ['campus_id', 'returned_on'], name: 'ix_lib_loan_open' },
    { fields: ['student_id'], name: 'ix_lib_loan_student' },
    { fields: ['staff_id'], name: 'ix_lib_loan_staff' },
    { fields: ['copy_id'], name: 'ix_lib_loan_copy' },
  ],
});
