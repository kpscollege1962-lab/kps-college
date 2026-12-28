/**
 * Step 63: the activity log and report print looks.
 *
 *   node src/scripts/addStep63.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep63.js --apply    -> full backup, then the changes
 *
 * - new table activity_logs: one row per request that changes something (and every sign-in): who,
 *   roles, campus, when, address, answer, and the database changes (old -> new per field).
 *   Written by utils/activityLog.js; read on Settings -> Activity log (Super Admin, School Admin).
 * - new table report_looks: the print / export window's default look per report (header picture,
 *   footer, paper, size), set by the Super Admin / School Admin.
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, ActivityLog, ReportLook } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await hasTable('activity_logs'))) todo.push(['new table activity_logs', () => ActivityLog.sync()]);
  if (!(await hasTable('report_looks'))) todo.push(['new table report_looks', () => ReportLook.sync()]);
  if (!todo.length) {
    console.log('Nothing to do: step 63 is already in place.');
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
  const { file, size } = backup('step63');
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
