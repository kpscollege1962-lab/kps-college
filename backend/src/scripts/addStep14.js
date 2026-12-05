/**
 * Step 14: the bank account(s) printed on each fee challan are stored on the challan.
 *
 *   node src/scripts/addStep14.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep14.js --apply    -> full backup, then the change
 *
 * Adds fee_challans.bank_accounts (TEXT, JSON list of { accountId, bankName, accountTitle,
 * accountNo }). Challans made from now on keep a copy of the bank they were printed with; older
 * challans stay NULL and keep printing the campus's current challan bank. Needs step 6. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const hasColumn = async (t, c) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c })).n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (!(await hasTable('fee_challans'))) throw new Error('Table fee_challans is missing: run step 6 first');
  if (await hasColumn('fee_challans', 'bank_accounts')) {
    console.log('Nothing to do: step 14 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - add fee_challans.bank_accounts');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step14');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE `fee_challans` ADD COLUMN `bank_accounts` TEXT NULL');
  console.log('done: add fee_challans.bank_accounts\n\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
