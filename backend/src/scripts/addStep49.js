/**
 * Step 49: remove six student records that have no enrollment (the school enters them again).
 *
 *   node src/scripts/addStep49.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep49.js --apply    -> full backup, then the change
 *
 * Found by GR No + name + father name, never by id. A student is SKIPPED when anything besides
 * parent contacts and admission register entries points at the record (enrollment, attendance,
 * library, cards...) or when it has a login, so one entered again and enrolled is never removed.
 * Deletes the student row, its contacts and its register entries, in one transaction.
 * Safe to re-run.
 */
require('dotenv').config();
const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const STUDENTS = [
  ['1738-1', 'ASAD ULLAH', 'MUHAMMAD KARIM'],
  ['1760-1', 'AWAIS KHAN', 'ASHRAF ALI'],
  ['1661-0', 'MUHAMMAD HASHAM', 'ABDUL WAHAB'],
  ['106-n', 'ANABIA GUL', 'NISAR AHMAD'],
  ['1680-1', 'HINA KHAN', 'RAHIM ZADA'],
  ['026-n', 'AL ANUD', 'SHAFI UD DIN'],
];
const OWN = ['student_contacts', 'student_register_entries']; // removed with the student

const select = (sql, replacements, transaction) => sequelize.query(sql, { replacements, transaction, type: QueryTypes.SELECT });

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const refs = await select(`SELECT TABLE_NAME t, COLUMN_NAME c FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'student_id'
    UNION SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'students'`);
  const remove = [];
  for (const [gr, name, father] of STUDENTS) {
    const found = await select('SELECT id, user_id FROM students WHERE gr_no = :gr AND full_name = :name AND father_name = :father', { gr, name, father });
    if (found.length !== 1) { console.log(`  - ${gr} ${name}: ${found.length ? 'found more than once, skipped' : 'not there'}`); continue; }
    const [s] = found;
    const own = [];
    const other = s.user_id ? ['login account'] : [];
    for (const r of refs) {
      const [{ n }] = await select(`SELECT COUNT(*) n FROM \`${r.t}\` WHERE \`${r.c}\` = :id`, { id: s.id });
      if (Number(n)) (OWN.includes(r.t) ? own : other).push(`${r.t} ${n}`);
    }
    if (other.length) { console.log(`  - ${gr} ${name}: SKIPPED, has ${other.join(', ')}`); continue; }
    console.log(`  - ${gr} ${name} (father ${father}): remove, with ${own.join(', ') || 'nothing else'}`);
    remove.push(s.id);
  }
  if (!remove.length) {
    console.log('\nNothing to do.');
    await sequelize.close();
    return;
  }
  if (!APPLY) {
    console.log(`\n${remove.length} student record(s). Dry run only. Run again with --apply to back up and remove them.`);
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step49');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.transaction(async (transaction) => {
    for (const t of OWN) await sequelize.query(`DELETE FROM ${t} WHERE student_id IN (:ids)`, { replacements: { ids: remove }, transaction });
    await sequelize.query('DELETE FROM students WHERE id IN (:ids)', { replacements: { ids: remove }, transaction });
  });
  console.log(`done: ${remove.length} student record(s) removed`);
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
