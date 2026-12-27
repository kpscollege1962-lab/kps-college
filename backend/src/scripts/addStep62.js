/**
 * Step 62: discipline and the Chief Proctor role.
 *
 *   node src/scripts/addStep62.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep62.js --apply    -> full backup, then the changes
 *
 * - roles: a new campus role CHIEF_PROCTOR ("Chief Proctor"): a teacher who also keeps the school's
 *   disciplinary rules, adds disciplinary records to students' / staff profiles and closes a leaving
 *   student's discipline account (needed for the SLC).
 * - new tables discipline_rules (per campus), discipline_records (student / staff, optional photo /
 *   PDF), discipline_clearances (closed / reopened, like fee_clearances).
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, Role, DisciplineRule, DisciplineRecord, DisciplineClearance } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await Role.findOne({ where: { name: 'CHIEF_PROCTOR' } }))) {
    todo.push(['role CHIEF_PROCTOR (Chief Proctor, campus role)', () => Role.create({ name: 'CHIEF_PROCTOR', label: 'Chief Proctor', layer: 'campus', is_active: 1 })]);
  }
  // order matters: records point at rules
  for (const [table, model] of [['discipline_rules', DisciplineRule], ['discipline_records', DisciplineRecord], ['discipline_clearances', DisciplineClearance]]) {
    if (!(await hasTable(table))) todo.push([`new table ${table}`, () => model.sync()]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 62 is already in place.');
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
  const { file, size } = backup('step62');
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
