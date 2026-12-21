/**
 * Step 39: exam papers of a subject per class level + who enters their marks.
 *
 *   node src/scripts/addStep39.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep39.js --apply    -> full backup, then the change
 *
 * - new table subject_level_papers (subject, class level, paper subject, order): English in 3rd =
 *   English Textbook, English Grammar, English Oral (Examination → Subject papers).
 * - new table exam_paper_teachers (campus, section, paper subject, teacher | NULL = exam office):
 *   who enters a paper's marks in that section (no row = the subject's timetable teacher).
 * - drops the table subject_markers of the first version of this step, only when it is empty.
 * Nothing else is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, SubjectLevelPaper, ExamPaperTeacher } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const has = async (table) => (await sequelize.query(`SHOW TABLES LIKE '${table}'`))[0].length > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await has('subject_level_papers'))) todo.push(['create table subject_level_papers (exam papers of a subject per class level)', () => SubjectLevelPaper.sync()]);
  if (!(await has('exam_paper_teachers'))) todo.push(['create table exam_paper_teachers (who enters a paper\'s marks per section)', () => ExamPaperTeacher.sync()]);
  if (await has('subject_markers')) {
    const [[row]] = await sequelize.query('SELECT COUNT(*) AS n FROM subject_markers');
    if (Number(row.n) === 0) todo.push(['drop the empty table subject_markers (first version of this step)', () => sequelize.query('DROP TABLE subject_markers')]);
    else console.log(`Note: subject_markers has ${row.n} row(s): it is kept (not used any more). Set those teachers again on Examination → Subject papers.\n`);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 39 is already in place.');
    await sequelize.close();
    return;
  }
  console.log(`Would do:\n${todo.map(([t]) => `  - ${t}`).join('\n')}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step39');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const [text, run] of todo) {
    await run();
    console.log(`done: ${text}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
