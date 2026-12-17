/**
 * Step 27: the student portal: notices / alerts and students' requests.
 *
 *   node src/scripts/addStep27.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep27.js --apply    -> full backup, then the new tables
 *
 * - portal_notices: notices written by the office for everyone, students or staff (one campus
 *   or every campus, optionally one class), shown between two dates.
 * - student_requests: a student's leave application, complaint or document request (birth
 *   certificate, bonafide, character certificate, duplicate SLC...), with the office's reply.
 * Only new tables: nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, PortalNotice, StudentRequest } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await hasTable('portal_notices'))) todo.push(['new table portal_notices (notices / alerts in the portal)', () => PortalNotice.sync()]);
  if (!(await hasTable('student_requests'))) todo.push(['new table student_requests (leave, complaints, document requests)', () => StudentRequest.sync()]);
  if (!todo.length) {
    console.log('Nothing to do: step 27 is already in place.');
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
  const { file, size } = backup('step27');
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
