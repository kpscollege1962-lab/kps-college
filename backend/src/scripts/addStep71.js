/**
 * Step 71: no page count on checked answer copies for the current exam only.
 *
 *   node src/scripts/addStep71.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep71.js --apply    -> full backup, then the change
 *
 * - exams.check_sheet_pages TINYINT(1) NOT NULL DEFAULT 1: 1 = the checked answer copy must have
 *   exactly the pages of the answer sheet + continuation sheets (step 57), as for every new exam.
 * - Set to 0 for the Dec 2026 Annual Examination (client, 31 Dec 2026: "temporary, only for this
 *   exam"): the exams already marked "no daily register" in step 43 (attendance_from_register = 0),
 *   i.e. that same exam at both campuses.
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query(
    'SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
    { replacements: [t, c] },
  );
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  const hasCol = await hasColumn('exams', 'check_sheet_pages');
  if (!hasCol) {
    todo.push(['exams.check_sheet_pages (1 = answer copies are page-counted; every exam)',
      () => sequelize.query('ALTER TABLE exams ADD COLUMN check_sheet_pages TINYINT(1) NOT NULL DEFAULT 1 AFTER attendance_from_register')]);
  }
  const [exams] = await sequelize.query(
    `SELECT e.id, e.name, c.name AS campus FROM exams e LEFT JOIN campuses c ON c.id = e.campus_id
     WHERE e.attendance_from_register = 0${hasCol ? ' AND e.check_sheet_pages = 1' : ''}`,
  );
  if (exams.length) {
    todo.push([`no page count for: ${exams.map((e) => `${e.name} (${e.campus ?? 'campus ?'}, exam ${e.id})`).join(', ')}`,
      () => sequelize.query(`UPDATE exams SET check_sheet_pages = 0 WHERE id IN (${exams.map((e) => Number(e.id)).join(',')})`)]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 71 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  for (const [label] of todo) console.log(`  - ${label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step71');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const [label, run] of todo) {
    await run();
    console.log(`done: ${label}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were made; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
