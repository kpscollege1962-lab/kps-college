/**
 * Step 57: continuation sheets are Double (4 pages) or Single (2 pages).
 *
 *   node src/scripts/addStep57.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep57.js --apply    -> full backup, then the change
 *
 * - exam_marks.extra_sheet_singles TEXT NULL: JSON list of the continuation sheet numbers that are
 *   SINGLE sheets (2 pages). Every other continuation sheet number is a double sheet (4 pages), so
 *   the numbers already entered count as double until changed on the Exam hall page.
 *   The checked answer sheet upload must then have 4 + 4 per double + 2 per single pages.
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', { replacements: [t, c] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (await hasColumn('exam_marks', 'extra_sheet_singles')) {
    console.log('Nothing to do: step 57 is already in place.');
    await sequelize.close();
    return;
  }
  const [[{ n }]] = await sequelize.query('SELECT COUNT(*) AS n FROM exam_marks WHERE extra_sheet_nos IS NOT NULL');
  console.log('Would do:');
  console.log('  - exam_marks.extra_sheet_singles (which continuation sheets are single, 2 pages)');
  console.log(`  - ${n} student paper(s) already have continuation sheet numbers: they count as Double (4 pages) until changed`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step57');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE exam_marks ADD COLUMN extra_sheet_singles TEXT NULL AFTER extra_sheet_nos');
  console.log('done: exam_marks.extra_sheet_singles');
  await sequelize.close();
};

main().catch(async (e) => { console.error(e); await sequelize.close(); process.exit(1); });
