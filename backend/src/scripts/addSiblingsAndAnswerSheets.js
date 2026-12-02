/**
 * Step 10: family challans for siblings, and checked answer sheets in award lists.
 *
 *   node src/scripts/addSiblingsAndAnswerSheets.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addSiblingsAndAnswerSheets.js --apply    -> full backup, then the changes
 *
 * Adds fee_challans.family_no (+ index) and exam_marks.answer_sheet_url / answer_sheet_public_id /
 * answer_sheet_name. Needs steps 6 and 8. No data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const hasColumn = async (t, c) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c })).n) > 0;
const hasIndex = async (t, i) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = :t AND index_name = :i', { t, i })).n) > 0;

const STEPS = [
  { table: 'fee_challans', label: 'fee_challans.family_no', done: () => hasColumn('fee_challans', 'family_no'),
    sql: 'ALTER TABLE `fee_challans` ADD COLUMN `family_no` VARCHAR(20) NULL' },
  { table: 'fee_challans', label: 'index on fee_challans.family_no', done: () => hasIndex('fee_challans', 'idx_fee_challan_family_no'),
    sql: 'ALTER TABLE `fee_challans` ADD INDEX `idx_fee_challan_family_no` (`family_no`)' },
  { table: 'exam_marks', label: 'exam_marks.answer_sheet_url', done: () => hasColumn('exam_marks', 'answer_sheet_url'),
    sql: 'ALTER TABLE `exam_marks` ADD COLUMN `answer_sheet_url` VARCHAR(500) NULL' },
  { table: 'exam_marks', label: 'exam_marks.answer_sheet_public_id', done: () => hasColumn('exam_marks', 'answer_sheet_public_id'),
    sql: 'ALTER TABLE `exam_marks` ADD COLUMN `answer_sheet_public_id` VARCHAR(255) NULL' },
  { table: 'exam_marks', label: 'exam_marks.answer_sheet_name', done: () => hasColumn('exam_marks', 'answer_sheet_name'),
    sql: 'ALTER TABLE `exam_marks` ADD COLUMN `answer_sheet_name` VARCHAR(255) NULL' },
];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  for (const t of ['fee_challans', 'exam_marks']) {
    if (!(await hasTable(t))) throw new Error(`Table ${t} is missing: run the earlier steps (6 and 8) first`);
  }
  const todo = [];
  for (const s of STEPS) {
    if (await s.done()) console.log(`already there, skipped: ${s.label}`);
    else todo.push(s);
  }
  if (!todo.length) {
    console.log('\nNothing to do: step 10 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('\nWould do:');
  for (const s of todo) console.log(`  - add ${s.label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('siblings-answer-sheets');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const s of todo) { await sequelize.query(s.sql); console.log(`done: ${s.label}`); }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were applied; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
