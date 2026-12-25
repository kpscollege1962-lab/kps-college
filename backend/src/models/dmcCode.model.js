const { DataTypes } = require('sequelize');

// The check number of a signed DMC (step 52): printed with a QR code, opened on /verify/<code>.
// One per exam + enrollment (the number stays when the class is signed again); `snapshot` = the
// result as it was signed (subject marks, total, %, grade …), `content_hash` = its SHA-256.
module.exports = (sequelize) => sequelize.define('DmcCode', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  code: { type: DataTypes.STRING(16), allowNull: false },
  exam_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'exams', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  enrollment_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  class_group_id: {
    type: DataTypes.INTEGER.UNSIGNED, allowNull: false,
    references: { model: 'class_groups', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE',
  },
  snapshot: { type: DataTypes.TEXT('medium'), allowNull: false, comment: 'JSON' },
  content_hash: { type: DataTypes.CHAR(64), allowNull: false },
  signed_at: { type: DataTypes.DATE, allowNull: false },
}, {
  tableName: 'dmc_codes',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['code'], name: 'uq_dmc_code' },
    { unique: true, fields: ['exam_id', 'enrollment_id'], name: 'uq_dmc_code_exam_enrollment' },
  ],
});
