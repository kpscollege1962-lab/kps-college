/**
 * Step 45: a sitting plan per paper day (shuffle the seats day by day).
 *
 *   node src/scripts/addStep45.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep45.js --apply    -> full backup, then the change
 *
 * - exam_seats.plan_day (VARCHAR(10) NOT NULL DEFAULT 'all'): 'all' = the whole-exam plan (every
 *   seat made so far), 'YYYY-MM-DD' = that paper day's own plan (a day without one uses 'all').
 * - the unique keys now include plan_day: one seat per student and one student per seat IN EACH plan
 *   (new keys added first, then the old ones dropped: the exam_id foreign key keeps an index).
 * Existing seats stay as they are (the whole-exam plan). Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM exam_seats LIKE 'plan_day'");
  const [idx] = await sequelize.query('SHOW INDEX FROM exam_seats');
  const has = (name) => idx.some((i) => i.Key_name === name);
  const todo = [];
  if (!cols.length) todo.push(['exam_seats.plan_day', "ALTER TABLE exam_seats ADD COLUMN plan_day VARCHAR(10) NOT NULL DEFAULT 'all' AFTER exam_id"]);
  if (!has('uq_exam_day_seat_student')) todo.push(['unique key (exam, plan day, student)', 'ALTER TABLE exam_seats ADD UNIQUE KEY uq_exam_day_seat_student (exam_id, plan_day, enrollment_id)']);
  if (!has('uq_exam_day_seat_place')) todo.push(['unique key (exam, plan day, room, row, desk, seat)', 'ALTER TABLE exam_seats ADD UNIQUE KEY uq_exam_day_seat_place (exam_id, plan_day, room_id, row_no, col_no, seat_no)']);
  if (has('uq_exam_seat_student')) todo.push(['drop the old key (exam, student)', 'ALTER TABLE exam_seats DROP INDEX uq_exam_seat_student']);
  if (has('uq_exam_seat_place')) todo.push(['drop the old key (exam, room, row, desk, seat)', 'ALTER TABLE exam_seats DROP INDEX uq_exam_seat_place']);
  if (!todo.length) {
    console.log('Nothing to do: step 45 is already in place.');
    await sequelize.close();
    return;
  }
  console.log(`Would do:\n${todo.map(([l]) => `  - ${l}`).join('\n')}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step45');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const [label, sql] of todo) {
    await sequelize.query(sql);
    console.log(`done: ${label}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
