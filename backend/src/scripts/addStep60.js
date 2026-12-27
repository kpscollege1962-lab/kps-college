/**
 * Step 60: promotion to the next session after the final (annual) exam.
 *
 *   node src/scripts/addStep60.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep60.js --apply    -> full backup, then the change
 *
 * - enrollments.status gets 'passed_out' (a student of the last class who reached the promotion
 *   percentage: the school is finished; listed with the leavers for the SLC) and 'completed' (the
 *   student was moved on to the next session by Promotion: this enrollment stays as the record of
 *   the old session, with its marks, DMCs and fees; a student has ONE active enrollment at a time).
 * - promotions: one row per student enrollment promoted from (campus, from / to session, exam, the
 *   student's %, the promotion %, outcome promoted | stayed | passed_out, the new enrollment, and when
 *   the office moved a student who stayed: reason re_exam | affidavit | other + note, who, when).
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};
const statusType = async () => {
  const [rows] = await sequelize.query("SELECT column_type AS t FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'enrollments' AND column_name = 'status'");
  return String(rows[0]?.t ?? '');
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await statusType()).includes("'completed'")) todo.push("enrollments.status: add 'passed_out' and 'completed'");
  if (!(await hasTable('promotions'))) todo.push('table promotions (who was promoted, stayed or passed out, and why a class was changed)');
  if (!todo.length) {
    console.log('Nothing to do: step 60 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  todo.forEach((t) => console.log(`  - ${t}`));
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step60');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);

  if (!(await statusType()).includes("'completed'")) {
    await sequelize.query("ALTER TABLE enrollments MODIFY status ENUM('active','transferred','withdrawn','passed_out','completed') NOT NULL DEFAULT 'active'");
    console.log("done: enrollments.status 'passed_out', 'completed'");
  }
  if (!(await hasTable('promotions'))) {
    await sequelize.query(`CREATE TABLE promotions (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      campus_id INT UNSIGNED NOT NULL,
      from_session_id INT UNSIGNED NOT NULL,
      to_session_id INT UNSIGNED NOT NULL,
      exam_id INT UNSIGNED NULL,
      student_id INT UNSIGNED NOT NULL,
      from_enrollment_id INT UNSIGNED NOT NULL,
      to_enrollment_id INT UNSIGNED NULL,
      percent DECIMAL(6,2) NULL,
      policy_percent DECIMAL(5,2) NOT NULL,
      outcome ENUM('promoted','stayed','passed_out') NOT NULL,
      changed_reason ENUM('re_exam','affidavit','other') NULL,
      changed_note VARCHAR(300) NULL,
      changed_by INT UNSIGNED NULL,
      changed_at DATETIME NULL,
      created_by INT UNSIGNED NULL,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_promotion_from (from_enrollment_id),
      KEY idx_promotion_campus_session (campus_id, from_session_id),
      KEY idx_promotion_to (to_enrollment_id),
      CONSTRAINT fk_promotion_campus FOREIGN KEY (campus_id) REFERENCES campuses (id) ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_promotion_from FOREIGN KEY (from_enrollment_id) REFERENCES enrollments (id) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    console.log('done: promotions');
  }
  await sequelize.close();
};

main().catch(async (e) => { console.error(e); await sequelize.close(); process.exit(1); });
