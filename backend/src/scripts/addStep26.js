/**
 * Step 26: bank accounts for all campuses, and SLO-based / exercise questions.
 *
 *   node src/scripts/addStep26.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep26.js --apply    -> full backup, then the changes
 *
 * - finance_accounts.campus_id may be NULL: NULL = a bank account shared by every campus (Cash &
 *   bank → "All campuses"). Each campus can use it (challans, payments, expenses, salaries); every
 *   ledger row still carries the campus it belongs to. Existing accounts keep their campus.
 * - question_bank.source ('slo' | 'exercise', NULL = not said, for questions written before) and
 *   question_bank.source_ref (the SLO, e.g. "SLO 3.2", or the exercise, e.g. "Ex 4.1 Q 5").
 * No data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const column = async (table, name) => {
  const [rows] = await sequelize.query(`SHOW COLUMNS FROM \`${table}\` LIKE '${name}'`);
  return rows[0] ?? null;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  const campusCol = await column('finance_accounts', 'campus_id');
  if (campusCol && campusCol.Null === 'NO') {
    todo.push(['finance_accounts.campus_id may be empty (= a bank account for all campuses)',
      'ALTER TABLE finance_accounts MODIFY campus_id INT UNSIGNED NULL']);
  }
  if (!(await column('question_bank', 'source'))) {
    todo.push(['question_bank.source (slo | exercise)',
      "ALTER TABLE question_bank ADD COLUMN source ENUM('slo','exercise') NULL AFTER type"]);
  }
  if (!(await column('question_bank', 'source_ref'))) {
    todo.push(['question_bank.source_ref (the SLO or the exercise)',
      'ALTER TABLE question_bank ADD COLUMN source_ref VARCHAR(200) NULL AFTER source']);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 26 is already in place.');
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
  const { file, size } = backup('step26');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const [label, sql] of todo) {
    await sequelize.query(sql);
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
