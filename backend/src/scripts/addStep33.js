/**
 * Step 33: each subject says what it is used for, and exam papers can be split from a subject.
 *
 *   node src/scripts/addStep33.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep33.js --apply    -> full backup, then the change
 *
 * - subjects.used_for 'both' | 'timetable' | 'exam' replaces subjects.exam_only:
 *     exam_only = 1                                   -> 'exam'
 *     Drill / Break / Recess / Assembly / Lunch       -> 'timetable'
 *     on exam date sheets but in no timetable slot    -> 'exam' (English Grammar, General Viva…)
 *     everything else                                 -> 'both'
 * - subjects.parent_subject_id: an exam paper split from a timetable subject (English Grammar from
 *   English Textbook). The parent's teacher of a class + section enters the part's marks.
 *   Nothing is linked by this script: link the parts on the Subjects page.
 * - subjects.exam_only is dropped. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const NON_EXAM = /^\s*(drill|break|recess|assembly|lunch)\s*$/i;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM subjects LIKE 'used_for'");
  if (cols.length) {
    console.log('Nothing to do: step 33 is already in place.');
    await sequelize.close();
    return;
  }
  const [hasExamOnly] = await sequelize.query("SHOW COLUMNS FROM subjects LIKE 'exam_only'");
  const [rows] = await sequelize.query(`
    SELECT s.id, s.name, ${hasExamOnly.length ? 's.exam_only' : '0'} AS exam_only,
      (SELECT COUNT(*) FROM timetable_slots t WHERE t.subject_id_1 = s.id OR t.subject_id_2 = s.id) AS slots,
      (SELECT COUNT(*) FROM exam_papers p WHERE p.subject_id = s.id) AS papers
    FROM subjects s ORDER BY s.name`);
  const plan = rows.map((s) => {
    let usedFor = 'both';
    if (Number(s.exam_only)) usedFor = 'exam';
    else if (NON_EXAM.test(s.name)) usedFor = 'timetable';
    else if (Number(s.papers) > 0 && Number(s.slots) === 0) usedFor = 'exam';
    return { ...s, usedFor };
  });
  console.log('Would do:\n  - subjects.used_for (both | timetable | exam), subjects.parent_subject_id (split from), drop subjects.exam_only');
  for (const kind of ['timetable', 'exam']) {
    const list = plan.filter((p) => p.usedFor === kind);
    console.log(`\n  ${kind === 'exam' ? 'Exams only' : 'Timetable only'} (${list.length}): ${list.map((p) => p.name).join(', ') || 'none'}`);
  }
  console.log(`\n  Timetable and exams: the other ${plan.filter((p) => p.usedFor === 'both').length} subjects`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step33');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query(`ALTER TABLE subjects
    ADD COLUMN used_for ENUM('both','timetable','exam') NOT NULL DEFAULT 'both' AFTER category,
    ADD COLUMN parent_subject_id INT UNSIGNED NULL AFTER used_for,
    ADD CONSTRAINT fk_subject_parent FOREIGN KEY (parent_subject_id) REFERENCES subjects (id) ON DELETE SET NULL ON UPDATE CASCADE`);
  for (const kind of ['timetable', 'exam']) {
    const ids = plan.filter((p) => p.usedFor === kind).map((p) => p.id);
    if (ids.length) await sequelize.query('UPDATE subjects SET used_for = ? WHERE id IN (?)', { replacements: [kind, ids] });
  }
  if (hasExamOnly.length) await sequelize.query('ALTER TABLE subjects DROP COLUMN exam_only');
  console.log('done: subjects.used_for, subjects.parent_subject_id; subjects.exam_only removed');
  console.log('\nFinished. Start the backend now, then link split papers on the Subjects page.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
