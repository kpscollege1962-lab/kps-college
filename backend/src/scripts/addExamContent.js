/**
 * Examination, part 2: course articulation (chapters + exam syllabi), question bank and
 * question papers built in the system, and admission entry tests.
 *
 *   node src/scripts/addExamContent.js            -> DRY RUN (changes nothing at all)
 *   node src/scripts/addExamContent.js --apply    -> full backup, then the changes
 *
 * Creates the missing tables: course_chapters, exam_syllabi, question_bank, exam_question_papers,
 * entry_tests, entry_test_papers, entry_test_applicants, entry_test_marks.
 * Needs step 8 (addExams.js) first. No existing table or data is changed. Safe to re-run.
 */
require('dotenv').config();
const {
  sequelize, CourseChapter, ExamSyllabus, QuestionBankItem, ExamQuestionPaper,
  EntryTest, EntryTestPaper, EntryTestApplicant, EntryTestMark,
} = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const MODELS = [CourseChapter, ExamSyllabus, QuestionBankItem, ExamQuestionPaper, EntryTest, EntryTestPaper, EntryTestApplicant, EntryTestMark];

const hasTable = async (t) => Number((await sequelize.query(
  'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t',
  { replacements: { t } },
))[0][0].n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (!(await hasTable('exam_papers'))) throw new Error('Run step 8 (node src/scripts/addExams.js --apply) first');
  const todo = [];
  for (const M of MODELS) {
    if (await hasTable(M.getTableName())) console.log(`already there, skipped: table ${M.getTableName()}`);
    else todo.push(M);
  }
  if (!todo.length) {
    console.log('\nNothing to do: these tables are already in place.');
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
  const { file, size } = backup('exam-content');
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
