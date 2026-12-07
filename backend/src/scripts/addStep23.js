/**
 * Step 23: Email addresses on the student record (the student's own and the father's).
 * Filled by the office or by the class in-charge (form master) of the student's class.
 *
 *   node src/scripts/addStep23.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep23.js --apply    -> full backup, then the changes
 *
 * - adds students.email and students.father_email (VARCHAR(150) NULL).
 * No existing data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasColumn = async (t, c) => Number((await one(
  'SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c },
)).n) > 0;

const COLUMNS = [
  ['email', "ALTER TABLE students ADD COLUMN email VARCHAR(150) NULL AFTER address"],
  ['father_email', "ALTER TABLE students ADD COLUMN father_email VARCHAR(150) NULL AFTER father_occupation"],
];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];

  for (const [col, sql] of COLUMNS) {
    if (await hasColumn('students', col)) console.log(`already there, skipped: students.${col}`);
    else todo.push({ label: `add column students.${col}`, run: () => sequelize.query(sql) });
  }

  if (!todo.length) {
    console.log('\nNothing to do: step 23 is already in place.');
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
  const { file, size } = backup('step23');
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
