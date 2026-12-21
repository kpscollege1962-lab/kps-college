const { DataTypes } = require('sequelize');

// Examination duties (step 42). role superintendent / deputy = for the whole exam (duty_date and
// room_id NULL); supervisor = one hall (room) on one paper day. The supervisor on duty writes the
// answer sheet and continuation sheet numbers of the students seated in that hall; the
// superintendent and the deputy may write them in every hall.
module.exports = (sequelize) => sequelize.define('ExamDuty', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  role: { type: DataTypes.ENUM('superintendent', 'deputy', 'supervisor'), allowNull: false },
  duty_date: { type: DataTypes.DATEONLY, allowNull: true },
  room_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'exam_rooms', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'staff', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  set_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
}, {
  tableName: 'exam_duties',
  timestamps: true,
  indexes: [
    { fields: ['exam_id', 'duty_date'], name: 'idx_exam_duty_exam' },
    { fields: ['staff_id'], name: 'idx_exam_duty_staff' },
  ],
});
