/**
 * Step 44: the student's own phone number.
 *
 *   node src/scripts/addStep44.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep44.js --apply    -> full backup, then the change
 *
 * - students.phone (VARCHAR(20) NULL): the student's own phone number, on the Personal tab of the
 *   student form (parents / guardians stay in student_contacts).
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM students LIKE 'phone'");
  if (cols.length) {
    console.log('Nothing to do: step 44 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - students.phone (the student\'s own phone number)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step44');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE students ADD COLUMN phone VARCHAR(20) NULL AFTER father_email');
  console.log('done: students.phone');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
