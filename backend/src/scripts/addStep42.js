/**
 * Step 42: written / oral papers and examination duties.
 *
 *   node src/scripts/addStep42.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep42.js --apply    -> full backup, then the changes
 *
 * - exam_papers.paper_mode ENUM('written','oral') NOT NULL DEFAULT 'written': an oral paper has no
 *   answer sheets and its class needs no seat that day (sitting plan).
 * - exam_duties: the superintendent and deputy superintendent of an exam (duty_date NULL) and the
 *   supervisors of each hall per paper day (duty_date + room_id). The supervisor writes the
 *   answer sheet / continuation sheet numbers of the students seated in their hall.
 * Existing papers stay 'written'. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, ExamDuty } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM exam_papers LIKE 'paper_mode'");
  const [tables] = await sequelize.query("SHOW TABLES LIKE 'exam_duties'");
  const todo = [];
  if (!cols.length) todo.push('exam_papers.paper_mode (written / oral)');
  if (!tables.length) todo.push('table exam_duties (superintendent, deputy, hall supervisors)');
  if (!todo.length) {
    console.log('Nothing to do: step 42 is already in place.');
    await sequelize.close();
    return;
  }
  console.log(`Would do:\n${todo.map((t) => `  - ${t}`).join('\n')}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step42');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  if (!cols.length) {
    await sequelize.query("ALTER TABLE exam_papers ADD COLUMN paper_mode ENUM('written','oral') NOT NULL DEFAULT 'written' AFTER obj_marks");
    console.log('done: exam_papers.paper_mode');
  }
  if (!tables.length) {
    await ExamDuty.sync();
    console.log('done: exam_duties');
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
