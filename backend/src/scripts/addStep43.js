/**
 * Step 43: an exam may count every student present instead of taking the daily register.
 *
 *   node src/scripts/addStep43.js                 -> DRY RUN (changes nothing)
 *   node src/scripts/addStep43.js --apply         -> full backup, then the change
 *   node src/scripts/addStep43.js --exams=1,2     -> choose the exams by id (default: the exams of
 *                                                    the Dec 2026 annual exam = not published and
 *                                                    held between 14 and 23 Dec 2026)
 *
 * - exams.attendance_from_register BOOLEAN NOT NULL DEFAULT TRUE: every exam (and every new one)
 *   takes the paper-day attendance from the daily register (step 40 rule).
 * - The chosen exams (the Dec 2026 annual exam, user's request) get FALSE: every student counts
 *   present on the award list, the hall page and the exam attendance page; Absent / Exempt can
 *   still be marked by hand on the award list.
 * Safe to re-run (only the chosen exams are switched off).
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const examsArg = process.argv.find((a) => a.startsWith('--exams='));
const chosenIds = examsArg ? examsArg.slice(8).split(',').map(Number).filter((n) => n > 0) : null;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM exams LIKE 'attendance_from_register'");
  // fixed window (not "today"): running this later elsewhere never switches off another exam
  const FROM = '2026-12-14';
  const TO = '2026-12-23';
  const [exams] = chosenIds
    ? await sequelize.query(`SELECT e.id, e.name, e.status, e.start_date, e.end_date, c.name campus FROM exams e JOIN campuses c ON c.id = e.campus_id WHERE e.id IN (${chosenIds.join(',')})`)
    : await sequelize.query(`SELECT e.id, e.name, e.status, e.start_date, e.end_date, c.name campus FROM exams e JOIN campuses c ON c.id = e.campus_id
        WHERE e.status <> 'published' AND e.start_date >= '${FROM}' AND e.start_date <= '${TO}'`);
  console.log(cols.length ? 'Column exams.attendance_from_register is already there.' : 'Would add: exams.attendance_from_register (default: from the daily register)');
  console.log(`\nExams that will count every student present (${chosenIds ? 'chosen' : `the annual exam held ${FROM} to ${TO}`}):`);
  if (!exams.length) console.log('  (none)');
  for (const e of exams) console.log(`  - #${e.id} ${e.name} · ${e.campus} · ${e.status} · ${String(e.start_date).slice(0, 10)} to ${String(e.end_date ?? '').slice(0, 10)}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step43');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  if (!cols.length) {
    await sequelize.query('ALTER TABLE exams ADD COLUMN attendance_from_register TINYINT(1) NOT NULL DEFAULT 1 AFTER overall_policy');
    console.log('done: exams.attendance_from_register');
  }
  if (exams.length) {
    await sequelize.query(`UPDATE exams SET attendance_from_register = 0 WHERE id IN (${exams.map((e) => e.id).join(',')})`);
    console.log(`done: ${exams.length} exam(s) count every student present`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
