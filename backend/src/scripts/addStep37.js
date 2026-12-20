/**
 * Step 37: exam paper postponement.
 *
 *   node src/scripts/addStep37.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep37.js --apply    -> full backup, then the change
 *
 * - exam_papers.postponed_from: the paper's ORIGINAL date when it was postponed (kept on a second
 *   postponement), shown as "Postponed (was Mon 14 Dec)" on the date sheet, prints and My exams;
 * - exam_papers.postpone_reason / postponed_at.
 * Existing papers are not changed (NULL = never postponed). Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM exam_papers LIKE 'postponed_from'");
  if (cols.length) {
    console.log('Nothing to do: step 37 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - exam_papers.postponed_from, postpone_reason, postponed_at (paper postponement)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step37');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query(`ALTER TABLE exam_papers
    ADD COLUMN postponed_from DATE NULL AFTER note,
    ADD COLUMN postpone_reason VARCHAR(255) NULL AFTER postponed_from,
    ADD COLUMN postponed_at DATETIME NULL AFTER postpone_reason`);
  console.log('done: exam_papers.postponed_from / postpone_reason / postponed_at');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
