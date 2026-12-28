/**
 * Step 64: pass policy and the result declaration date of an exam.
 *
 *   node src/scripts/addStep64.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep64.js --apply    -> full backup, then the changes
 *
 * - exams.pass_policy 'paper' | 'aggregate' (default 'paper' = today's rule: the student passes only
 *   when every paper is passed; 'aggregate' = the total % reaches the exam's pass %).
 * - exams.result_declare_on DATE NULL: the date the result is declared, set with the exam; printed
 *   on the DMC as "Result declared on" (empty = the day the results were published).
 * Existing exams keep the single paper rule. Safe to re-run.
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
  if (!(await hasColumn('exams', 'pass_policy'))) {
    todo.push(['exams.pass_policy (single paper | aggregate marks, default single paper)',
      () => sequelize.query("ALTER TABLE exams ADD COLUMN pass_policy ENUM('paper','aggregate') NOT NULL DEFAULT 'paper' AFTER pass_percent")]);
  }
  if (!(await hasColumn('exams', 'result_declare_on'))) {
    todo.push(['exams.result_declare_on (result declaration date)',
      () => sequelize.query('ALTER TABLE exams ADD COLUMN result_declare_on DATE NULL AFTER pass_policy')]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 64 is already in place.');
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
  const { file, size } = backup('step64');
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
