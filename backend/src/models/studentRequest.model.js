const { DataTypes } = require('sequelize');

// A student's application to the school office (step 27): leave (from / to), a complaint, or a
// document (birth certificate, bonafide, character certificate, duplicate SLC...). The class and
// campus are copied from the active enrollment when it is made. The office answers with a status
// and a reply. Never deleted: the student can cancel a pending one.
module.exports = (sequelize) => sequelize.define('StudentRequest', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'students', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'enrollments', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  class_group_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  section_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  type: { type: DataTypes.ENUM('leave', 'complaint', 'document'), allowNull: false },
  document_type: { type: DataTypes.STRING(40), allowNull: true, comment: 'birth_certificate | bonafide | character | duplicate_slc | other' },
  subject: { type: DataTypes.STRING(200), allowNull: false },
  details: { type: DataTypes.TEXT, allowNull: true },
  from_date: { type: DataTypes.DATEONLY, allowNull: true },
  to_date: { type: DataTypes.DATEONLY, allowNull: true },
  attachment_url: { type: DataTypes.STRING(500), allowNull: true },
  attachment_public_id: { type: DataTypes.STRING(300), allowNull: true },
  attachment_name: { type: DataTypes.STRING(200), allowNull: true },
  status: {
    type: DataTypes.ENUM('pending', 'in_progress', 'approved', 'rejected', 'resolved', 'issued', 'cancelled'),
    allowNull: false, defaultValue: 'pending',
  },
  reply: { type: DataTypes.TEXT, allowNull: true },
  handled_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  handled_at: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'student_requests',
  timestamps: true,
  personTitle: false,
  indexes: [
    { fields: ['campus_id', 'status'], name: 'ix_student_req_campus_status' },
    { fields: ['student_id'], name: 'ix_student_req_student' },
    { fields: ['section_id', 'type', 'status', 'from_date'], name: 'ix_student_req_leave' },
  ],
});
