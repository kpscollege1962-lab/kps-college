/**
 * Step 75: messages to parents and staff (email by itself, WhatsApp opened by the office).
 *
 *   node src/scripts/addStep75.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep75.js --apply    -> full backup, then the change
 *
 * - new table messages: every message with its text, number / email, and what became of it
 *   (waiting, sent, failed, skipped). ref + channel + is_test is unique: nothing is told twice.
 * - new table message_settings: test mode, greeting, which messages are on and their wording.
 *   Test mode is ON until the office switches it off on the Messages page: until then nothing goes
 *   to a parent, only to the test number / email.
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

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
  if (!(await hasTable('messages'))) {
    todo.push(['new table messages (every message to parents and staff, with its history)',
      () => sequelize.query(`CREATE TABLE messages (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        kind VARCHAR(30) NOT NULL,
        channel VARCHAR(10) NOT NULL COMMENT 'whatsapp | email',
        campus_id INT UNSIGNED NULL,
        audience VARCHAR(12) NOT NULL COMMENT 'guardian | staff | applicant | user',
        student_id INT UNSIGNED NULL,
        staff_id INT UNSIGNED NULL,
        applicant_id INT UNSIGNED NULL,
        to_name VARCHAR(160) NULL,
        about VARCHAR(200) NULL,
        address VARCHAR(190) NULL,
        subject VARCHAR(200) NULL,
        body TEXT NOT NULL,
        source VARCHAR(20) NULL,
        source_id INT UNSIGNED NULL,
        ref VARCHAR(150) NOT NULL,
        is_test TINYINT(1) NOT NULL DEFAULT 0,
        status VARCHAR(10) NOT NULL DEFAULT 'waiting',
        note VARCHAR(255) NULL,
        sent_to VARCHAR(190) NULL,
        tries TINYINT UNSIGNED NOT NULL DEFAULT 0,
        not_before DATE NULL,
        expires_on DATE NULL,
        sent_at DATETIME NULL,
        sent_by INT UNSIGNED NULL,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL,
        UNIQUE KEY uq_message_ref (ref, channel, is_test),
        KEY idx_message_status (status, channel),
        KEY idx_message_campus (campus_id, created_at),
        KEY idx_message_source (source, source_id),
        CONSTRAINT fk_message_campus FOREIGN KEY (campus_id) REFERENCES campuses (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_message_student FOREIGN KEY (student_id) REFERENCES students (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_message_staff FOREIGN KEY (staff_id) REFERENCES staff (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_message_applicant FOREIGN KEY (applicant_id) REFERENCES entry_test_applicants (id) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT fk_message_sender FOREIGN KEY (sent_by) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`)]);
  }
  if (!(await hasTable('message_settings'))) {
    todo.push(['new table message_settings (test mode, wording, which messages are on)',
      () => sequelize.query(`CREATE TABLE message_settings (
        name VARCHAR(40) NOT NULL PRIMARY KEY,
        value TEXT NULL,
        updated_by INT UNSIGNED NULL,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL,
        CONSTRAINT fk_message_setting_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`)]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 75 is already in place.');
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
  const { file, size } = backup('step75');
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
