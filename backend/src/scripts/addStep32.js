/**
 * Step 32: the marks sheet (result card) logic.
 *
 *   node src/scripts/addStep32.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep32.js --apply    -> full backup, then the change
 *
 * - exam_papers.obj_marks: the Objective / Oral part of a paper's total (the rest is Subjective;
 *   NULL / 0 = the whole paper is subjective, as before).
 * - exam_marks.obj_obtained, subj_obtained: the two parts a student got (marks stays the total).
 * - exams.overall_policy: how the session's overall result is worked out on this exam's result
 *   card (this exam only = "one examination", all added, or weighted). NULL = this exam only.
 * Existing papers and marks are not changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const CHANGES = [
  ['exam_papers', 'obj_marks', 'ALTER TABLE exam_papers ADD COLUMN obj_marks DECIMAL(6,2) NULL AFTER total_marks', 'exam_papers.obj_marks (Objective / Oral part of the total)'],
  ['exam_marks', 'obj_obtained', 'ALTER TABLE exam_marks ADD COLUMN obj_obtained DECIMAL(6,2) NULL AFTER marks', 'exam_marks.obj_obtained'],
  ['exam_marks', 'subj_obtained', 'ALTER TABLE exam_marks ADD COLUMN subj_obtained DECIMAL(6,2) NULL AFTER obj_obtained', 'exam_marks.subj_obtained'],
  ['exams', 'overall_policy', 'ALTER TABLE exams ADD COLUMN overall_policy JSON NULL AFTER grade_scale', 'exams.overall_policy (how the overall result of the session is worked out)'],
];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  for (const c of CHANGES) {
    const [cols] = await sequelize.query(`SHOW COLUMNS FROM ${c[0]} LIKE '${c[1]}'`);
    if (!cols.length) todo.push(c);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 32 is already in place.');
    await sequelize.close();
    return;
  }
  console.log(`Would do:\n${todo.map((c) => `  - ${c[3]}`).join('\n')}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step32');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const c of todo) {
    await sequelize.query(c[2]);
    console.log(`done: ${c[3]}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
