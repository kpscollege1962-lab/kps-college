/**
 * Step 24: Special assignments and the quote of the day on the assignment sheets.
 *
 *   node src/scripts/addStep24.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep24.js --apply    -> full backup, then the changes
 *
 * - homeworks.type gets a third kind 'special' (a longer assignment with its own assigned and
 *   due date, besides the day's classwork and homework).
 * - new table homework_day_quotes: ONE quote per day for both campuses, printed on every
 *   assignment sheet (proforma) of that day.
 * No existing data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, HomeworkDayQuote } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one(
  'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t },
)).n) > 0;
const columnType = async (t, c) => (await one(
  'SELECT COLUMN_TYPE AS type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c },
))?.type ?? null;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];

  const type = await columnType('homeworks', 'type');
  if (!type) throw new Error('Table homeworks (column type) not found: run the earlier steps first');
  if (type.includes("'special'")) console.log("already there, skipped: homeworks.type 'special'");
  else {
    todo.push({
      label: "homeworks.type: add the kind 'special'",
      run: () => sequelize.query("ALTER TABLE homeworks MODIFY COLUMN type ENUM('homework','classwork','special') NOT NULL DEFAULT 'homework'"),
    });
  }

  if (await hasTable('homework_day_quotes')) console.log('already there, skipped: table homework_day_quotes');
  else {
    todo.push({
      label: 'create table homework_day_quotes',
      run: () => HomeworkDayQuote.sync(),
    });
  }

  if (!todo.length) {
    console.log('\nNothing to do: step 24 is already in place.');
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
  const { file, size } = backup('step24');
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
