/**
 * Step 74: question papers that are answered ON the paper, with their own serial numbers.
 *
 *   node src/scripts/addStep74.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep74.js --apply    -> full backup, then the change
 *
 * - exam_papers.answer_on_paper TINYINT(1) NOT NULL DEFAULT 0: 1 = the students of this class write
 *   in the question paper itself (Nursery, KG, 1st ...): no separate answer sheet. Chosen on
 *   Examination -> Paper making -> "Answer on the question paper".
 * - exam_question_papers.text_size VARCHAR(10) NULL: size of the letters on such a paper
 *   (normal | large | xlarge; NULL = by the class).
 * - new table exam_paper_copies: one row per printed copy, with its serial number (Q00001, never
 *   used twice) and its number of pages. The student of a copy is the one whose
 *   exam_marks.answer_sheet_no is that serial number.
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query(
    'SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?',
    { replacements: [t, c] },
  );
  return Number(rows[0].n) > 0;
};
const hasTable = async (t) => {
  const [rows] = await sequelize.query(
    'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?',
    { replacements: [t] },
  );
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await hasColumn('exam_papers', 'answer_on_paper'))) {
    todo.push(['exam_papers.answer_on_paper (0 = separate answer sheets, as now)',
      () => sequelize.query('ALTER TABLE exam_papers ADD COLUMN answer_on_paper TINYINT(1) NOT NULL DEFAULT 0 AFTER paper_mode')]);
  }
  if (!(await hasColumn('exam_question_papers', 'text_size'))) {
    todo.push(['exam_question_papers.text_size (letters of a paper answered on the paper)',
      () => sequelize.query('ALTER TABLE exam_question_papers ADD COLUMN text_size VARCHAR(10) NULL AFTER layout')]);
  }
  if (!(await hasTable('exam_paper_copies'))) {
    todo.push(['new table exam_paper_copies (printed copies with their serial numbers)',
      () => sequelize.query(`CREATE TABLE exam_paper_copies (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        exam_paper_id INT UNSIGNED NOT NULL,
        question_paper_id INT UNSIGNED NOT NULL,
        serial_no VARCHAR(20) NULL,
        pages TINYINT UNSIGNED NOT NULL,
        made_by INT UNSIGNED NULL,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL,
        UNIQUE KEY uq_paper_copy_serial (serial_no),
        KEY idx_paper_copy_paper (exam_paper_id),
        KEY idx_paper_copy_set (question_paper_id),
        CONSTRAINT fk_paper_copy_paper FOREIGN KEY (exam_paper_id) REFERENCES exam_papers (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_paper_copy_set FOREIGN KEY (question_paper_id) REFERENCES exam_question_papers (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_paper_copy_maker FOREIGN KEY (made_by) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`)]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 74 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  for (const [label] of todo) console.log(`  - ${label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step74');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const [label, run] of todo) {
    await run();
    console.log(`done: ${label}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were made; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
