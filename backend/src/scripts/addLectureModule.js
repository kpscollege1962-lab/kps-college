/**
 * Step 15: Lecture → Course content (PDFs per class + subject, split into chapters), whiteboards
 * and the lecture log.
 *
 *   node src/scripts/addLectureModule.js            -> DRY RUN (changes nothing at all)
 *   node src/scripts/addLectureModule.js --apply    -> full backup, then the changes
 *
 * Creates the missing tables: course_materials, course_material_chapters, lecture_boards,
 * lecture_board_pages, lecture_logs. Needs step 9 (course_chapters). No existing table or data is
 * changed. Safe to re-run.
 */
require('dotenv').config();
const {
  sequelize, CourseMaterial, CourseMaterialChapter, LectureBoard, LectureBoardPage, LectureLog,
} = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const MODELS = [CourseMaterial, CourseMaterialChapter, LectureBoard, LectureBoardPage, LectureLog];

const hasTable = async (t) => Number((await sequelize.query(
  'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t',
  { replacements: { t } },
))[0][0].n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (!(await hasTable('course_chapters'))) throw new Error('Run step 9 (node src/scripts/addExamContent.js --apply) first');
  const todo = [];
  for (const M of MODELS) {
    if (await hasTable(M.getTableName())) console.log(`already there, skipped: table ${M.getTableName()}`);
    else todo.push(M);
  }
  if (!todo.length) {
    console.log('\nNothing to do: step 15 is already in place.');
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
  const { file, size } = backup('step15');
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
