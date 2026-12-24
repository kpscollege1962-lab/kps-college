/**
 * Step 47: permanent (sibling) and temporary fee concessions.
 *
 *   node src/scripts/addStep47.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep47.js --apply    -> full backup, then the change
 *
 * student_concessions gets:
 * - duration ENUM('permanent','temporary') NOT NULL DEFAULT 'permanent': permanent = sibling
 *   concession of the STUDENT (stays from session to session until switched off); temporary = given
 *   by hand for a range of months (medical leave, hardship...).
 * - student_id (the student; filled from the enrollment for every existing row): a concession now
 *   follows the student, not one enrollment.
 * - from_month / to_month DATE NULL (first day of the first / last month) for temporary ones.
 * - kind gains 'medical' (medical leave).
 * Existing rows (all sibling) become permanent; nothing is switched off. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query('SHOW COLUMNS FROM student_concessions');
  const has = (name) => cols.some((c) => c.Field === name);
  const kindCol = cols.find((c) => c.Field === 'kind');
  const todo = [];
  if (!has('duration')) todo.push('student_concessions.duration (permanent | temporary; existing rows = permanent)');
  if (!has('student_id')) todo.push('student_concessions.student_id (filled from the enrollment of every existing row)');
  if (!has('from_month')) todo.push('student_concessions.from_month / to_month (months of a temporary concession)');
  if (!String(kindCol?.Type ?? '').includes("'medical'")) todo.push("student_concessions.kind gains 'medical'");
  if (!todo.length) {
    console.log('Nothing to do: step 47 is already in place.');
    await sequelize.close();
    return;
  }
  const [[{ n }]] = await sequelize.query('SELECT COUNT(*) n FROM student_concessions');
  console.log(`Would do:\n${todo.map((t) => `  - ${t}`).join('\n')}\n\n${n} existing concession(s) become permanent; none is switched off.`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step47');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);

  if (!String(kindCol?.Type ?? '').includes("'medical'")) {
    await sequelize.query("ALTER TABLE student_concessions MODIFY kind ENUM('sibling','staff_child','merit','need','medical','other') NOT NULL");
    console.log("done: kind + 'medical'");
  }
  if (!has('duration')) {
    await sequelize.query("ALTER TABLE student_concessions ADD COLUMN duration ENUM('permanent','temporary') NOT NULL DEFAULT 'permanent' AFTER kind");
    console.log('done: duration');
  }
  if (!has('student_id')) {
    await sequelize.query('ALTER TABLE student_concessions ADD COLUMN student_id INT UNSIGNED NULL AFTER enrollment_id');
    await sequelize.query('UPDATE student_concessions c JOIN enrollments e ON e.id = c.enrollment_id SET c.student_id = e.student_id');
    await sequelize.query('ALTER TABLE student_concessions MODIFY student_id INT UNSIGNED NOT NULL');
    await sequelize.query('ALTER TABLE student_concessions ADD CONSTRAINT fk_concession_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE RESTRICT ON UPDATE CASCADE');
    await sequelize.query('CREATE INDEX idx_concession_student ON student_concessions (student_id)');
    console.log('done: student_id (filled)');
  }
  if (!has('from_month')) {
    await sequelize.query('ALTER TABLE student_concessions ADD COLUMN from_month DATE NULL AFTER duration, ADD COLUMN to_month DATE NULL AFTER from_month');
    console.log('done: from_month / to_month');
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
