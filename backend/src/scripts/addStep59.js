/**
 * Step 59: timetable prints (header / footer per report, "in force from" date) and temporary timetables.
 *
 *   node src/scripts/addStep59.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep59.js --apply    -> full backup, then the change
 *
 * - campuses.timetable_print TEXT NULL: JSON { effectiveFrom, signers [..], reports { class|staff|subject|rota:
 *   { title: english|urdu|combined|none, signer } } }. NULL = the campus's title variant + footer as before.
 * - timetable_periods.temp_id / timetable_slots.temp_id (INT UNSIGNED NOT NULL DEFAULT 0): 0 = the normal
 *   timetable, else the temporary timetable the row belongs to. The unique key of a campus's periods becomes
 *   (campus_id, temp_id, period_number), so a temporary timetable has its own P1, P2...
 * - timetable_temps: a temporary timetable (campus, session, title, reason, draft | issued).
 * - timetable_temp_days: the dates it is for.
 * Existing rows all get temp_id 0 (the normal timetable): nothing changes for them.
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', { replacements: [t, c] });
  return Number(rows[0].n) > 0;
};
const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};
const hasIndex = async (t, name) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ?', { replacements: [t, name] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await hasColumn('campuses', 'timetable_print'))) todo.push('campuses.timetable_print (header / footer per timetable print, "in force from" date)');
  if (!(await hasColumn('timetable_periods', 'temp_id'))) todo.push('timetable_periods.temp_id (0 = normal timetable)');
  if (!(await hasIndex('timetable_periods', 'uq_campus_temp_period'))) todo.push('periods unique key (campus, temp_id, period number)');
  if (!(await hasColumn('timetable_slots', 'temp_id'))) todo.push('timetable_slots.temp_id (0 = normal timetable)');
  if (!(await hasTable('timetable_temps'))) todo.push('table timetable_temps (temporary timetables)');
  if (!(await hasTable('timetable_temp_days'))) todo.push('table timetable_temp_days (their dates)');
  if (!todo.length) {
    console.log('Nothing to do: step 59 is already in place.');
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
  const { file, size } = backup('step59');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);

  if (!(await hasColumn('campuses', 'timetable_print'))) {
    await sequelize.query('ALTER TABLE campuses ADD COLUMN timetable_print TEXT NULL AFTER footer_text');
    console.log('done: campuses.timetable_print');
  }
  if (!(await hasColumn('timetable_periods', 'temp_id'))) {
    await sequelize.query("ALTER TABLE timetable_periods ADD COLUMN temp_id INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0 = normal timetable, else timetable_temps.id' AFTER campus_id");
    console.log('done: timetable_periods.temp_id');
  }
  if (!(await hasIndex('timetable_periods', 'uq_campus_temp_period'))) {
    // The new key starts with campus_id, so the campus foreign key keeps an index when the old one goes.
    await sequelize.query('ALTER TABLE timetable_periods ADD UNIQUE KEY uq_campus_temp_period (campus_id, temp_id, period_number)');
    if (await hasIndex('timetable_periods', 'uq_campus_period')) {
      await sequelize.query('ALTER TABLE timetable_periods DROP INDEX uq_campus_period');
    }
    console.log('done: periods unique key (campus, temp_id, period number)');
  }
  if (!(await hasColumn('timetable_slots', 'temp_id'))) {
    await sequelize.query("ALTER TABLE timetable_slots ADD COLUMN temp_id INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '0 = normal timetable, else timetable_temps.id' AFTER period_id, ADD KEY idx_slot_temp (temp_id)");
    console.log('done: timetable_slots.temp_id');
  }
  if (!(await hasTable('timetable_temps'))) {
    await sequelize.query(`CREATE TABLE timetable_temps (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      campus_id INT UNSIGNED NOT NULL,
      session_id INT UNSIGNED NOT NULL,
      title VARCHAR(120) NOT NULL,
      reason VARCHAR(500) NULL,
      status ENUM('draft','issued') NOT NULL DEFAULT 'draft',
      created_by INT UNSIGNED NULL,
      issued_by INT UNSIGNED NULL,
      issued_at DATETIME NULL,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      KEY idx_temp_campus (campus_id, session_id),
      CONSTRAINT fk_temp_campus FOREIGN KEY (campus_id) REFERENCES campuses (id) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
    console.log('done: timetable_temps');
  }
  if (!(await hasTable('timetable_temp_days'))) {
    await sequelize.query(`CREATE TABLE timetable_temp_days (
      id INT UNSIGNED NOT NULL AUTO_INCREMENT,
      temp_id INT UNSIGNED NOT NULL,
      campus_id INT UNSIGNED NOT NULL,
      date DATE NOT NULL,
      created_at DATETIME NOT NULL,
      updated_at DATETIME NOT NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_temp_day (temp_id, date),
      KEY idx_temp_day_campus (campus_id, date),
      CONSTRAINT fk_temp_day_temp FOREIGN KEY (temp_id) REFERENCES timetable_temps (id) ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`);
    console.log('done: timetable_temp_days');
  }
  await sequelize.close();
};

main().catch(async (e) => { console.error(e); await sequelize.close(); process.exit(1); });
