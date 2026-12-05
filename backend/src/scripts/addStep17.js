/**
 * Step 17: each person's own appearance (Settings → Appearance: light / dark, style, colours).
 *
 *   node src/scripts/addStep17.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep17.js --apply    -> full backup, then the change
 *
 * Adds users.appearance (VARCHAR, JSON such as {"theme":"light","style":"glass","palette":"kps"};
 * NULL = the default look). No existing data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasColumn = async (t, c) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c })).n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (await hasColumn('users', 'appearance')) {
    console.log('already there, skipped: users.appearance\n\nNothing to do: step 17 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - add users.appearance');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step17');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE `users` ADD COLUMN `appearance` VARCHAR(120) NULL');
  console.log('done: add users.appearance');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
