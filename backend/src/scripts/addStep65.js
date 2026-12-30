/**
 * Step 65: paper weightage, marks for attendance and class performance inside a paper.
 *
 *   node src/scripts/addStep65.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep65.js --apply    -> full backup, then the changes
 *
 * - exam_papers.attendance_marks / performance_marks DECIMAL(6,2) NULL: the part of the paper's total
 *   given for attendance (from the daily register) and for class performance; the written / oral
 *   part is the rest. NULL = not used (every paper made before).
 * - exam_marks.attendance_obtained / performance_obtained DECIMAL(6,2) NULL: a student's marks of
 *   those parts (exam_marks.marks = the whole paper, all parts added).
 * Existing papers and marks are not changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query(
    'SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
    { replacements: [t, c] },
  );
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  const cols = [
    ['exam_papers', 'attendance_marks', 'obj_marks', 'marks of the paper for attendance'],
    ['exam_papers', 'performance_marks', 'attendance_marks', 'marks of the paper for class performance'],
    ['exam_marks', 'attendance_obtained', 'subj_obtained', "a student's attendance marks"],
    ['exam_marks', 'performance_obtained', 'attendance_obtained', "a student's class performance marks"],
  ];
  for (const [t, c, after, what] of cols) {
    if (!(await hasColumn(t, c))) {
      todo.push([`${t}.${c} (${what})`, () => sequelize.query(`ALTER TABLE ${t} ADD COLUMN ${c} DECIMAL(6,2) NULL AFTER ${after}`)]);
    }
  }
  if (!todo.length) {
    console.log('Nothing to do: step 65 is already in place.');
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
  const { file, size } = backup('step65');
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
