/**
 * Step 38: examination additions (client list, Dec 2026).
 *
 *   node src/scripts/addStep38.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep38.js --apply    -> full backup, then the changes
 *
 * New tables:
 * - exam_exclusions     classes / sections / students left out of a scheduled exam (with reason)
 * - exam_fines          fines of the examination (absent, late, duplicate admit card, …)
 * - class_tests         class tests and quizzes a teacher schedules for their classes
 * - class_test_marks    marks of a class test / quiz
 * - exam_rooms          examination rooms of a campus (rows x columns of desks)
 * - exam_seats          the sitting plan of an exam (room, desk, seat per candidate)
 * - exam_paper_makers   teachers the exam office opens paper making to
 * New columns:
 * - exam_marks.extra_sheets, exam_marks.extra_sheet_files (extra / continuation sheets)
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const {
  sequelize, ExamExclusion, ExamFine, ClassTest, ClassTestMark, ExamRoom, ExamSeat, ExamPaperMaker,
} = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};
const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query(`SHOW COLUMNS FROM ${t} LIKE ?`, { replacements: [c] });
  return rows.length > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  // order matters: marks need tests, seats need rooms
  for (const [table, model] of [
    ['exam_exclusions', ExamExclusion], ['exam_fines', ExamFine], ['class_tests', ClassTest], ['class_test_marks', ClassTestMark],
    ['exam_rooms', ExamRoom], ['exam_seats', ExamSeat], ['exam_paper_makers', ExamPaperMaker],
  ]) {
    if (!(await hasTable(table))) todo.push([`new table ${table}`, () => model.sync()]);
  }
  if (!(await hasColumn('exam_marks', 'extra_sheets'))) {
    todo.push(['exam_marks.extra_sheets + extra_sheet_files (extra / continuation sheets)', () => sequelize.query(`ALTER TABLE exam_marks
      ADD COLUMN extra_sheets TINYINT UNSIGNED NULL AFTER answer_sheet_name,
      ADD COLUMN extra_sheet_files TEXT NULL AFTER extra_sheets`)]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 38 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  for (const [label] of todo) console.log(`  - ${label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step38');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const [label, run] of todo) {
    await run();
    console.log(`done: ${label}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were made; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
