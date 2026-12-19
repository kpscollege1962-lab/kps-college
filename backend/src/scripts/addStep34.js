/**
 * Step 34: fee clearance (the accounts office closes a student's fee account before the SLC).
 *
 *   node src/scripts/addStep34.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep34.js --apply    -> full backup, then the change
 *
 * - new table fee_clearances: who closed a student's fee account, when, the note, what was paid,
 *   and (when reopened) who / when / why. A school leaving certificate is refused until the
 *   student's account is closed. Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, FeeClearance } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (await hasTable('fee_clearances')) {
    console.log('Nothing to do: step 34 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - new table fee_clearances (fee account closed for the school leaving certificate)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step34');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await FeeClearance.sync();
  console.log('done: new table fee_clearances');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
