/**
 * Examination module: exams, date sheets (papers), award lists, marks, roll numbers, paper files.
 *
 *   node src/scripts/addExams.js            -> DRY RUN (changes nothing at all)
 *   node src/scripts/addExams.js --apply    -> full backup, then the changes
 *
 * Creates the missing tables: exams, exam_papers, exam_award_lists, exam_marks, exam_candidates,
 * exam_paper_files. No existing table is changed. Safe to re-run: existing tables are skipped.
 */
require('dotenv').config();
const {
  sequelize, Exam, ExamPaper, ExamAwardList, ExamMark, ExamCandidate, ExamPaperFile,
} = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const MODELS = [Exam, ExamPaper, ExamAwardList, ExamMark, ExamCandidate, ExamPaperFile]; // in FK order

const hasTable = async (t) => Number((await sequelize.query(
  'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t',
  { replacements: { t } },
))[0][0].n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  for (const M of MODELS) {
    if (await hasTable(M.getTableName())) console.log(`already there, skipped: table ${M.getTableName()}`);
    else todo.push(M);
  }
  if (!todo.length) {
    console.log('\nNothing to do: the examination tables are already in place.');
    await sequelize.close();
    return;
  }
  console.log('\nWould do:');
  for (const M of todo) console.log(`  - create table ${M.getTableName()}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('exams');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const M of todo) { await M.sync(); console.log(`done: table ${M.getTableName()}`); }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nTables printed as "done" above were created; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
