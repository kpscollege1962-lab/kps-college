/**
 * Step 31: a student who leaves is marked, never deleted.
 *
 *   node src/scripts/addStep31.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep31.js --apply    -> full backup, then the change
 *
 * - enrollments.left_on, status_reason, status_changed_by, status_changed_at: when an enrollment
 *   becomes Left school (withdrawn) / Transferred, the date, the reason and who did it. The
 *   student's marks, roll numbers, fees and attendance stay; setting it back to Active brings
 *   everything back. Existing enrollments are not changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM enrollments LIKE 'left_on'");
  if (cols.length) {
    console.log('Nothing to do: step 31 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - enrollments.left_on, status_reason, status_changed_by, status_changed_at (who left, when and why)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step31');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query(`ALTER TABLE enrollments
    ADD COLUMN left_on DATE NULL AFTER status,
    ADD COLUMN status_reason VARCHAR(255) NULL AFTER left_on,
    ADD COLUMN status_changed_by INT UNSIGNED NULL AFTER status_reason,
    ADD COLUMN status_changed_at DATETIME NULL AFTER status_changed_by`);
  console.log('done: enrollments.left_on, status_reason, status_changed_by, status_changed_at');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
