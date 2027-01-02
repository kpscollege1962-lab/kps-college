const { DataTypes } = require('sequelize');

// A message to a parent or a staff member (step 75): prepared by the software when something happens
// (child absent, challan made, result out ...). Emails go out by themselves (messages/services/
// sender.service); a WhatsApp message waits until the office opens it in WhatsApp and presses Send.
// The rows are also the history: who, when, which number, sent / failed and why.
//   ref + channel + is_test  unique: the same thing is never told twice
//   status  waiting | sending (an email on its way) | sent | failed | skipped
module.exports = (sequelize) => sequelize.define('Message', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  kind: { type: DataTypes.STRING(30), allowNull: false },
  channel: { type: DataTypes.STRING(10), allowNull: false, comment: 'whatsapp | email' },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  audience: { type: DataTypes.STRING(12), allowNull: false, comment: 'guardian | staff | applicant | user' },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'students', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  applicant_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'entry_test_applicants', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  to_name: { type: DataTypes.STRING(160), allowNull: true },
  about: { type: DataTypes.STRING(200), allowNull: true, comment: 'the student / staff member it is about' },
  address: { type: DataTypes.STRING(190), allowNull: true, comment: 'WhatsApp number (923001234567) or email' },
  subject: { type: DataTypes.STRING(200), allowNull: true },
  body: { type: DataTypes.TEXT, allowNull: false },
  source: { type: DataTypes.STRING(20), allowNull: true },
  source_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  ref: { type: DataTypes.STRING(150), allowNull: false },
  is_test: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  status: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'waiting' },
  note: { type: DataTypes.STRING(255), allowNull: true, comment: 'why it failed or was left out' },
  sent_to: { type: DataTypes.STRING(190), allowNull: true, comment: 'where it really went (the test number in test mode)' },
  tries: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0 },
  not_before: { type: DataTypes.DATEONLY, allowNull: true },
  expires_on: { type: DataTypes.DATEONLY, allowNull: true },
  sent_at: { type: DataTypes.DATE, allowNull: true },
  sent_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'messages',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['ref', 'channel', 'is_test'], name: 'uq_message_ref' },
    { fields: ['status', 'channel'], name: 'idx_message_status' },
    { fields: ['campus_id', 'created_at'], name: 'idx_message_campus' },
    { fields: ['source', 'source_id'], name: 'idx_message_source' },
  ],
});
