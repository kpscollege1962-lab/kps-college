const { DataTypes } = require('sequelize');

const userRef = { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' };

// One examination of a campus in a session (a monthly test, mid term, final ...).
// status: draft (office builds the date sheet) -> scheduled (date sheet, roll numbers and admit
// cards visible to students) -> marking (teachers enter marks) -> published (results visible to
// students, marks locked). The office can step back.
module.exports = (sequelize) => sequelize.define('Exam', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  campus_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'campuses', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  session_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'academic_sessions', key: 'id' }, onDelete: 'RESTRICT', onUpdate: 'CASCADE' },
  name: { type: DataTypes.STRING(120), allowNull: false },
  kind: { type: DataTypes.ENUM('test', 'mid_term', 'final', 'other'), allowNull: false, defaultValue: 'test' },
  start_date: { type: DataTypes.DATEONLY, allowNull: true },
  end_date: { type: DataTypes.DATEONLY, allowNull: true },
  status: { type: DataTypes.ENUM('draft', 'scheduled', 'marking', 'published'), allowNull: false, defaultValue: 'draft' },
  pass_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 33 },
  // step 64: 'paper' = pass every paper (single paper policy), 'aggregate' = the total % reaches pass_percent
  pass_policy: { type: DataTypes.ENUM('paper', 'aggregate'), allowNull: false, defaultValue: 'paper' },
  result_declare_on: { type: DataTypes.DATEONLY, allowNull: true, comment: 'Result declaration date, printed on the DMC (step 64)' },
  // [{ grade: 'A1', min: 80, remark: 'Outstanding' }, ...] highest first; the last has min 0.
  grade_scale: { type: DataTypes.JSON, allowNull: true },
  overall_policy: { type: DataTypes.JSON, allowNull: true }, // overall result of the session on the result card (step 32)
  // step 43: the paper-day attendance comes from the daily register (true, every new exam); false =
  // every student counts present (the award list is marked by hand; used for the Dec 2026 annual exam)
  attendance_from_register: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  // false = checked answer copies are not page-counted (step 71: only the Dec 2026 Annual Examination)
  check_sheet_pages: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  instructions: { type: DataTypes.TEXT, allowNull: true, comment: 'Printed on admit cards' },
  datesheet_rules: { type: DataTypes.TEXT, allowNull: true, comment: 'Rules and regulations printed with the date sheet (addStep11.js)' },
  roll_prefix: { type: DataTypes.STRING(10), allowNull: true },
  // the school exam this campus exam belongs to (both campuses together; addStep22.js)
  school_exam_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'school_exams', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
  results_published_at: { type: DataTypes.DATE, allowNull: true },
  results_published_by: userRef,
  created_by: userRef,
  updated_by: userRef,
}, {
  tableName: 'exams',
  timestamps: true,
  indexes: [{ fields: ['campus_id', 'session_id'], name: 'idx_exam_campus_session' }],
});
