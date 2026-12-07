/**
 * Step 21: Student fees (a student's own amount for a fee head, e.g. transport per route).
 *
 *   node src/scripts/addStep21.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep21.js --apply    -> full backup, then the changes
 *
 * - creates the table student_fee_items.
 * No existing data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, StudentFeeItem } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];

  if (await hasTable('student_fee_items')) console.log('already there, skipped: table student_fee_items');
  else todo.push({ label: 'create table student_fee_items', run: () => StudentFeeItem.sync() });

  if (!todo.length) {
    console.log('\nNothing to do: step 21 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('\nWould do:');
  for (const t of todo) console.log(`  - ${t.label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step21');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const t of todo) { await t.run(); console.log(`done: ${t.label}`); }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were made; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
