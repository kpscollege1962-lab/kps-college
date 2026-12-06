const { DataTypes } = require('sequelize');
const { json } = require('./cardTemplate.model');

// Cards & certificates → one person's card in an issue.
// code = the card's own number (printed and in its QR code; the public check looks it up).
// data = the person's details AT ISSUE (name, class, photo …) so a certificate never changes later;
// "Re-issue" refreshes them. extra_text = the person's own line (e.g. "1st position in class 5").
module.exports = (sequelize) => sequelize.define('CardIssueItem', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  issue_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'card_issues', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  student_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'students', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  staff_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'staff', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  code: { type: DataTypes.STRING(16), allowNull: false, unique: 'uq_card_item_code' },
  extra_text: { type: DataTypes.STRING(300), allowNull: true },
  data: json('data'),
  status: { type: DataTypes.ENUM('issued', 'withdrawn'), allowNull: false, defaultValue: 'issued' },
  withdrawn_at: { type: DataTypes.DATE, allowNull: true },
  withdrawn_reason: { type: DataTypes.STRING(255), allowNull: true },
}, {
  tableName: 'card_issue_items',
  timestamps: true,
  personTitle: false,
  indexes: [
    { fields: ['issue_id'], name: 'idx_card_item_issue' },
    { fields: ['student_id'], name: 'idx_card_item_student' },
    { fields: ['staff_id'], name: 'idx_card_item_staff' },
  ],
});
