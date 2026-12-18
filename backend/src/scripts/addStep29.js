/**
 * Step 29: a personal to-do list (Notices & requests → To do).
 *
 *   node src/scripts/addStep29.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep29.js --apply    -> full backup, then the new table
 *
 * - todo_items: a person's own tasks (title, note, due date, done), private to the account.
 * Only a new table: nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, TodoItem } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [rows] = await sequelize.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'todo_items'");
  if (Number(rows[0].n) > 0) {
    console.log('Nothing to do: step 29 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - new table todo_items (each person\'s own to-do list)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step29');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await TodoItem.sync();
  console.log('done: todo_items');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
