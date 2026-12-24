/**
 * Step 50: remove two enrolled student records at the school's request (they are entered again):
 * 1680-n HINA KHAN and 1065-N ANABIA GUL, Female Campus.
 *
 *   node src/scripts/addStep50.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep50.js --apply    -> full backup, then the change
 *
 * NOT part of migrateAll.js: it deletes ENROLLED students. Matched by GR No + name + father name +
 * the day the record was added, so a student entered again later never matches.
 * Removes: enrollment, unpaid challans with their lines, attendance, contacts, register entries,
 * the student. Stops, changing nothing, on a payment, a login or a record of any other kind.
 */
require('dotenv').config();
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const STUDENTS = [
  ['1680-n', 'HINA KHAN', 'RAHIM ZADA', '2026-12-21'],
  ['1065-N', 'ANABIA GUL', 'NISAR AHMAD', '2026-12-18'],
];
const ALLOWED = ['attendance_records', 'enrollments', 'fee_challans', 'student_contacts', 'student_register_entries'];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const select = (sql, replacements) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
  const refs = await select(`SELECT TABLE_NAME t, COLUMN_NAME c, IF(COLUMN_NAME LIKE '%enrollment_id', 'enrollments', 'students') r
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND (COLUMN_NAME LIKE '%student_id' OR COLUMN_NAME LIKE '%enrollment_id')
    UNION SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IN ('students', 'enrollments')`);
  const challanRefs = await select(`SELECT TABLE_NAME t, COLUMN_NAME c FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'fee_challans' AND TABLE_NAME <> 'fee_challan_items'`);
  const students = [];
  const enrollments = [];
  const challans = [];
  for (const [gr, name, father, added] of STUDENTS) {
    const [s] = await select(`SELECT id, user_id FROM students WHERE gr_no = :gr AND full_name = :name AND father_name = :father AND DATE(created_at) = :added`, { gr, name, father, added });
    if (!s) { console.log(`  - ${gr} ${name}: not there`); continue; }
    if (s.user_id) throw new Error(`${gr} ${name} has a login account`);
    const en = (await select('SELECT id FROM enrollments WHERE student_id = :id', { id: s.id })).map((x) => x.id);
    const has = [];
    for (const r of refs) {
      const list = r.r === 'students' ? [s.id] : en;
      if (!list.length) continue;
      const [{ n }] = await select(`SELECT COUNT(*) n FROM \`${r.t}\` WHERE \`${r.c}\` IN (:list)`, { list });
      if (!Number(n)) continue;
      if (!ALLOWED.includes(r.t)) throw new Error(`${gr} ${name} has other records: ${r.t} (${n})`);
      has.push(`${r.t} ${n}`);
    }
    const ch = en.length ? await select('SELECT id, challan_no, paid_amount, status, family_no FROM fee_challans WHERE enrollment_id IN (:en)', { en }) : [];
    for (const c of ch) {
      if (Number(c.paid_amount) > 0 || c.status !== 'unpaid') throw new Error(`Challan ${c.challan_no} is not simply unpaid`);
      if (c.family_no) throw new Error(`Challan ${c.challan_no} is on family challan ${c.family_no}`);
      for (const r of challanRefs) {
        const [{ n }] = await select(`SELECT COUNT(*) n FROM \`${r.t}\` WHERE \`${r.c}\` = :id`, { id: c.id });
        if (Number(n)) throw new Error(`Challan ${c.challan_no} is used by ${r.t}`);
      }
    }
    console.log(`  - ${gr} ${name} (father ${father}): remove, with ${has.join(', ')}${ch.length ? ` (${ch.map((c) => c.challan_no).join(', ')})` : ''}`);
    students.push(s.id); enrollments.push(...en); challans.push(...ch.map((c) => c.id));
  }
  if (!students.length) { console.log('\nNothing to do.'); await sequelize.close(); return; }
  if (!APPLY) { console.log('\nDry run only. Run again with --apply to back up and remove them.'); await sequelize.close(); return; }

  const { file, size } = backup('step50');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.transaction(async (transaction) => {
    const del = (t, c, ids) => (ids.length ? sequelize.query(`DELETE FROM ${t} WHERE ${c} IN (:ids)`, { replacements: { ids }, transaction }) : null);
    await del('fee_challan_items', 'challan_id', challans);
    await del('fee_challans', 'id', challans);
    await del('attendance_records', 'student_id', students);
    await del('enrollments', 'id', enrollments);
    await del('student_contacts', 'student_id', students);
    await del('student_register_entries', 'student_id', students);
    await del('students', 'id', students);
  });
  console.log(`done: ${students.length} student record(s) removed`);
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nSTOPPED, nothing was removed:', err.message);
  await sequelize.close();
  process.exit(1);
});
