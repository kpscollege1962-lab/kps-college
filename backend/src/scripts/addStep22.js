/**
 * Step 22: school exams (one examination for both campuses).
 *
 *   node src/scripts/addStep22.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep22.js --apply    -> full backup, then the changes
 *
 * - creates the table school_exams.
 * - adds exams.school_exam_id (NULL = an exam of one campus only) with its index and foreign key.
 * No existing data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, SchoolExam } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const hasColumn = async (t, c) => Number((await one(
  'SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c },
)).n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await hasTable('exams'))) throw new Error('Table exams is missing: run step 8 (addExams.js) first.');

  if (await hasTable('school_exams')) console.log('already there, skipped: table school_exams');
  else todo.push({ label: 'create table school_exams', run: () => SchoolExam.sync() });

  if (await hasColumn('exams', 'school_exam_id')) console.log('already there, skipped: exams.school_exam_id');
  else {
    todo.push({
      label: 'exams.school_exam_id (+ index, foreign key to school_exams)',
      run: async () => {
        await sequelize.query('ALTER TABLE exams ADD COLUMN school_exam_id INT UNSIGNED NULL AFTER roll_prefix, ADD INDEX idx_exam_school_exam (school_exam_id)');
        await sequelize.query('ALTER TABLE exams ADD CONSTRAINT fk_exam_school_exam FOREIGN KEY (school_exam_id) REFERENCES school_exams (id) ON DELETE SET NULL ON UPDATE CASCADE');
      },
    });
  }

  if (!todo.length) {
    console.log('\nNothing to do: step 22 is already in place.');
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
  const { file, size } = backup('step22');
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
