/**
 * Step 28: exam-only papers.
 *
 *   node src/scripts/addStep28.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep28.js --apply    -> full backup, then the change
 *
 * - subjects.exam_only (default 0): a paper typed on an exam date sheet ("Or type a paper": Viva,
 *   English Grammar…) is saved as an exam-only subject: it works in the date sheet, award lists,
 *   results and DMCs, but never shows in the Subjects list or the timetable.
 * Existing subjects stay normal school subjects. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM subjects LIKE 'exam_only'");
  // step 33 replaced exam_only with used_for: never add it back
  const [later] = await sequelize.query("SHOW COLUMNS FROM subjects LIKE 'used_for'");
  if (cols.length || later.length) {
    console.log('Nothing to do: step 28 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - subjects.exam_only (papers typed on a date sheet stay out of the Subjects list and the timetable)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step28');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE subjects ADD COLUMN exam_only TINYINT(1) NOT NULL DEFAULT 0 AFTER category');
  console.log('done: subjects.exam_only');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
