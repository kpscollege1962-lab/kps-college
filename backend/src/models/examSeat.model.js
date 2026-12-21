const { DataTypes } = require('sequelize');

// The sitting plan of an exam (step 38): each candidate's room, desk (row, column) and seat on the
// desk; made after the roll numbers are given. Step 45: plan_day 'all' = the whole-exam plan,
// 'YYYY-MM-DD' = that paper day's own plan (a day without one uses 'all').
module.exports = (sequelize) => sequelize.define('ExamSeat', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  plan_day: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'all' },
  room_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_rooms', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  row_no: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
  col_no: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false },
  seat_no: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 1 },
}, {
  tableName: 'exam_seats',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['exam_id', 'plan_day', 'enrollment_id'], name: 'uq_exam_day_seat_student' },
    { unique: true, fields: ['exam_id', 'plan_day', 'room_id', 'row_no', 'col_no', 'seat_no'], name: 'uq_exam_day_seat_place' },
  ],
});
