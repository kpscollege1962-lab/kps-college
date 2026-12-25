const { DataTypes } = require('sequelize');

// One signature on a document (step 52): the results of a class in an exam (DMCs, doc_type 'dmc')
// or an issue of certificates ('card_issue'). slot = who signs ('form_master' per section,
// 'exam_controller', 'principal').
// The signer's picture is COPIED here when they sign, so a later change of their signature never
// changes a signed document. Never deleted: cancelled with who / when / why (voided_*).
module.exports = (sequelize) => sequelize.define('DocSignature', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'campuses', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  doc_type: { type: DataTypes.ENUM('dmc', 'card_issue'), allowNull: false },
  exam_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  class_group_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  card_issue_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'card_issues', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  // DMCs: the section the form master signed for (step 54); NULL = the whole class (Controller)
  section_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'sections', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  slot: { type: DataTypes.STRING(30), allowNull: false },
  user_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
  signer_name: { type: DataTypes.STRING(150), allowNull: false },
  // the Super Admin who put this signature on the line with someone's saved signature (step 54);
  // NULL = signed by the signer themselves
  applied_by: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
  image: { type: DataTypes.TEXT('medium'), allowNull: false },
  // the campus's school stamp, copied when the Principal signs (step 53); NULL = none
  stamp: { type: DataTypes.TEXT('medium'), allowNull: true },
  content_hash: { type: DataTypes.CHAR(64), allowNull: false, comment: 'SHA-256 of what was signed' },
  signed_at: { type: DataTypes.DATE, allowNull: false },
  voided_at: { type: DataTypes.DATE, allowNull: true },
  voided_by: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: true,
    references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE',
  },
  void_reason: { type: DataTypes.STRING(200), allowNull: true },
}, {
  tableName: 'doc_signatures',
  timestamps: true,
  indexes: [
    { fields: ['doc_type', 'exam_id', 'class_group_id'], name: 'ix_doc_signature_dmc' },
    { fields: ['card_issue_id'], name: 'ix_doc_signature_issue' },
  ],
});
