/**
 * Step 48: exam fines can print on the student's fee card.
 *
 *   node src/scripts/addStep48.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep48.js --apply    -> full backup, then the change
 *
 * - exam_fines.on_fee_card (TINYINT(1) NOT NULL DEFAULT 0): the fine prints on the fee card.
 * Existing fines stay off the card until switched on. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM exam_fines LIKE 'on_fee_card'");
  if (cols.length) {
    console.log('Nothing to do: step 48 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - exam_fines.on_fee_card (print the fine on the fee card; existing fines = no)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step48');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE exam_fines ADD COLUMN on_fee_card TINYINT(1) NOT NULL DEFAULT 0 AFTER amount');
  console.log('done: exam_fines.on_fee_card');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
