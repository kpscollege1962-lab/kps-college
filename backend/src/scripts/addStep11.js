/**
 * Step 11: sibling families set by hand, date sheet rules, answer sheet numbers, "matching" questions.
 *
 *   node src/scripts/addStep11.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep11.js --apply    -> full backup, then the changes
 *
 * Adds students.fee_family_code, exams.datesheet_rules, exam_marks.answer_sheet_no, and the type
 * 'matching' to question_bank.type. No data is changed. Needs steps 8 and 9. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const hasColumn = async (t, c) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c })).n) > 0;
const columnType = async (t, c) => (await one('SELECT column_type AS t FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c }))?.t ?? '';

const STEPS = [
  { label: 'students.fee_family_code', done: () => hasColumn('students', 'fee_family_code'),
    sql: 'ALTER TABLE `students` ADD COLUMN `fee_family_code` VARCHAR(30) NULL' },
  { label: 'exams.datesheet_rules', done: () => hasColumn('exams', 'datesheet_rules'),
    sql: 'ALTER TABLE `exams` ADD COLUMN `datesheet_rules` TEXT NULL' },
  { label: 'exam_marks.answer_sheet_no', done: () => hasColumn('exam_marks', 'answer_sheet_no'),
    sql: 'ALTER TABLE `exam_marks` ADD COLUMN `answer_sheet_no` VARCHAR(30) NULL' },
  { label: "question_bank.type gains 'matching'", done: async () => (await columnType('question_bank', 'type')).includes("'matching'"),
    sql: "ALTER TABLE `question_bank` MODIFY COLUMN `type` ENUM('mcq','true_false','fill_blank','matching','short','long') NOT NULL" },
];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  for (const t of ['students', 'exams', 'exam_marks', 'question_bank']) {
    if (!(await hasTable(t))) throw new Error(`Table ${t} is missing: run the earlier steps first`);
  }
  const todo = [];
  for (const s of STEPS) {
    if (await s.done()) console.log(`already there, skipped: ${s.label}`);
    else todo.push(s);
  }
  if (!todo.length) {
    console.log('\nNothing to do: step 11 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('\nWould do:');
  for (const s of todo) console.log(`  - ${s.label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step11');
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
