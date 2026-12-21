/**
 * Step 40: numbers of the extra (continuation) answer sheets.
 *
 *   node src/scripts/addStep40.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep40.js --apply    -> full backup, then the change
 *
 * - exam_marks.extra_sheet_nos (TEXT NULL, JSON list): the numbers of the extra sheets a student
 *   was given in the hall, typed on the award list (several per student).
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM exam_marks LIKE 'extra_sheet_nos'");
  if (cols.length) {
    console.log('Nothing to do: step 40 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - exam_marks.extra_sheet_nos (numbers of the extra answer sheets)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step40');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE exam_marks ADD COLUMN extra_sheet_nos TEXT NULL AFTER extra_sheet_files');
  console.log('done: exam_marks.extra_sheet_nos');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
