const { DataTypes } = require('sequelize');

// A student's marks in one paper. attendance absent = 0 marks (fails the paper); exempt = the
// paper does not count for this student (left out of their total).
module.exports = (sequelize) => sequelize.define('ExamMark', {
  id: { type: DataTypes.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  exam_paper_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'exam_papers', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  enrollment_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, references: { model: 'enrollments', key: 'id' }, onDelete: 'CASCADE', onUpdate: 'CASCADE' },
  attendance: { type: DataTypes.ENUM('present', 'absent', 'exempt'), allowNull: false, defaultValue: 'present' },
  marks: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  obj_obtained: { type: DataTypes.DECIMAL(6, 2), allowNull: true }, // the two parts (step 32); marks = their sum
  subj_obtained: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  // a student's attendance / class performance marks of the paper (step 65); marks = every part added
  attendance_obtained: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  performance_obtained: { type: DataTypes.DECIMAL(6, 2), allowNull: true },
  remarks: { type: DataTypes.STRING(255), allowNull: true },
  // The student's checked answer sheet (photo / PDF on Cloudinary). Added by
  // scripts/addSiblingsAndAnswerSheets.js.
  answer_sheet_no: { type: DataTypes.STRING(30), allowNull: true }, // written on the answer sheet (addStep11.js)
  answer_sheet_url: { type: DataTypes.STRING(500), allowNull: true },
  answer_sheet_public_id: { type: DataTypes.STRING(255), allowNull: true },
  answer_sheet_name: { type: DataTypes.STRING(255), allowNull: true },
  // Extra (continuation) sheets tied to the answer sheet (step 38): how many were given in the
  // hall, and their checked copies [{ url, publicId, name }] (photo / PDF).
  extra_sheets: { type: DataTypes.TINYINT.UNSIGNED, allowNull: true },
  extra_sheet_files: {
    type: DataTypes.TEXT,
    allowNull: true,
    get() {
      const raw = this.getDataValue('extra_sheet_files');
      if (!raw) return [];
      try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; }
    },
    set(v) { this.setDataValue('extra_sheet_files', Array.isArray(v) && v.length ? JSON.stringify(v) : null); },
  },
  // the numbers of the extra sheets given in the hall (step 40), e.g. ["A-1042", "A-1043"];
  // extra_sheets = how many (the numbers, or the checked copies when more)
  extra_sheet_nos: {
    type: DataTypes.TEXT,
    allowNull: true,
    get() {
      const raw = this.getDataValue('extra_sheet_nos');
      if (!raw) return [];
      try { const v = JSON.parse(raw); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
    },
    set(v) { this.setDataValue('extra_sheet_nos', Array.isArray(v) && v.length ? JSON.stringify(v) : null); },
  },
  // which of those numbers are SINGLE continuation sheets (2 pages); the others are double (4
  // pages) (step 57). The checked answer sheet upload = 4 + 4 per double + 2 per single pages.
  extra_sheet_singles: {
    type: DataTypes.TEXT,
    allowNull: true,
    get() {
      const raw = this.getDataValue('extra_sheet_singles');
      if (!raw) return [];
      try { const v = JSON.parse(raw); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
    },
    set(v) { this.setDataValue('extra_sheet_singles', Array.isArray(v) && v.length ? JSON.stringify(v) : null); },
  },
  entered_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL', onUpdate: 'CASCADE' },
}, {
  tableName: 'exam_marks',
  timestamps: true,
  indexes: [
    { unique: true, fields: ['exam_paper_id', 'enrollment_id'], name: 'uq_exam_mark_paper_enrollment' },
    { fields: ['enrollment_id'], name: 'idx_exam_mark_enrollment' },
  ],
});
