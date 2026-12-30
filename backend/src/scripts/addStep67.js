/**
 * Step 67: separate challans per group (transport, examination, fines …).
 *
 *   node src/scripts/addStep67.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep67.js --apply    -> full backup, then the changes
 *
 * - fee_heads.challan_group VARCHAR(40) NULL: the challan a head is billed on. NULL = the main fee
 *   challan (every head today); a name (Transport, Examination, Fines …) = its own challan, with its
 *   own number, amount, payments and arrears. Set in Fees → Fee setup → Fee heads.
 * - fee_challans.challan_group VARCHAR(40) NOT NULL DEFAULT '': '' = the main challan.
 * - The unique key (enrollment, session, month, year) becomes (…, challan_group): one challan per
 *   student, month AND group.
 * Every existing head and challan stays on the main challan. Safe to re-run.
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
const keyColumns = async (t, k) => {
  const [rows] = await sequelize.query(
    'SELECT column_name AS c FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? ORDER BY seq_in_index',
    { replacements: [t, k] },
  );
  return rows.map((r) => r.c ?? r.C ?? r.COLUMN_NAME);
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await hasColumn('fee_heads', 'challan_group'))) {
    todo.push(['fee_heads.challan_group (the challan a fee head is billed on; empty = the main challan)',
      () => sequelize.query('ALTER TABLE fee_heads ADD COLUMN challan_group VARCHAR(40) NULL AFTER frequency')]);
  }
  if (!(await hasColumn('fee_challans', 'challan_group'))) {
    todo.push(["fee_challans.challan_group ('' = the main challan)",
      () => sequelize.query("ALTER TABLE fee_challans ADD COLUMN challan_group VARCHAR(40) NOT NULL DEFAULT '' AFTER year")]);
  }
  const cols = await keyColumns('fee_challans', 'uq_challan_enrollment_period');
  if (!cols.includes('challan_group')) {
    todo.push(['one challan per student, month AND group (unique key uq_challan_enrollment_period)',
      () => sequelize.query(`ALTER TABLE fee_challans ${cols.length ? 'DROP INDEX uq_challan_enrollment_period, ' : ''}ADD UNIQUE KEY uq_challan_enrollment_period (enrollment_id, session_id, month, year, challan_group)`)]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 67 is already in place.');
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
  const { file, size } = backup('step67');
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
