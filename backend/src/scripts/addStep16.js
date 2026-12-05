/**
 * Step 16: photos of students and staff, and Lecture → Syllabus (yearly plan per class + subject).
 *
 *   node src/scripts/addStep16.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep16.js --apply    -> full backup, then the changes
 *
 * Adds students.photo_url / photo_public_id and staff.photo_url / photo_public_id, and creates the
 * tables syllabus_plans and syllabus_plan_items. Needs step 9 (course_chapters). No existing data
 * is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, SyllabusPlan, SyllabusPlanItem } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const hasColumn = async (t, c) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c })).n) > 0;

const COLUMNS = [
  ['students', 'photo_url', 'VARCHAR(500) NULL'],
  ['students', 'photo_public_id', 'VARCHAR(255) NULL'],
  ['staff', 'photo_url', 'VARCHAR(500) NULL'],
  ['staff', 'photo_public_id', 'VARCHAR(255) NULL'],
];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (!(await hasTable('course_chapters'))) throw new Error('Run step 9 (node src/scripts/addExamContent.js --apply) first');
  const todo = [];
  for (const [t, c, def] of COLUMNS) {
    if (await hasColumn(t, c)) console.log(`already there, skipped: ${t}.${c}`);
    else todo.push({ label: `add ${t}.${c}`, run: () => sequelize.query(`ALTER TABLE \`${t}\` ADD COLUMN \`${c}\` ${def}`) });
  }
  for (const M of [SyllabusPlan, SyllabusPlanItem]) {
    if (await hasTable(M.getTableName())) console.log(`already there, skipped: table ${M.getTableName()}`);
    else todo.push({ label: `create table ${M.getTableName()}`, run: () => M.sync() });
  }
  if (!todo.length) {
    console.log('\nNothing to do: step 16 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('\nWould do:');
  for (const t of todo) console.log(`  - ${t.label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step16');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const t of todo) { await t.run(); console.log(`done: ${t.label}`); }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were made; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
