/**
 * Step 69: challans printed Combined or Individual (a slip per fee category).
 *
 *   node src/scripts/addStep69.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep69.js --apply    -> full backup, then the changes
 *
 * - fee_payments.challan_part VARCHAR(20) NULL: the slip of an "individual" print a payment paid
 *   (fees | facilities | fines); NULL = the whole challan (every payment so far).
 * - fee_heads.challan_group is no longer set in Fee setup (client, 31 Dec 2026: "no need of separate
 *   selection in fee heads"): a head given its own challan in step 67 goes back to the main challan,
 *   so Generate makes ONE challan per student again and the print splits it by category instead.
 *   Challans already made keep their group.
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

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await hasColumn('fee_payments', 'challan_part'))) {
    todo.push(['fee_payments.challan_part (the slip of an individual print a payment paid; empty = the whole challan)',
      () => sequelize.query('ALTER TABLE fee_payments ADD COLUMN challan_part VARCHAR(20) NULL AFTER account_id')]);
  }
  if (await hasColumn('fee_heads', 'challan_group')) {
    const [heads] = await sequelize.query(
      "SELECT h.id, h.name, h.challan_group, c.name AS campus FROM fee_heads h LEFT JOIN campuses c ON c.id = h.campus_id WHERE h.challan_group IS NOT NULL AND h.challan_group <> ''",
    );
    if (heads.length) {
      todo.push([`fee heads back on the main challan: ${heads.map((h) => `${h.name} (${h.campus ?? 'campus ?'}, was "${h.challan_group}")`).join(', ')}`,
        () => sequelize.query("UPDATE fee_heads SET challan_group = NULL WHERE challan_group IS NOT NULL AND challan_group <> ''")]);
    }
  }
  if (!todo.length) {
    console.log('Nothing to do: step 69 is already in place.');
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
  const { file, size } = backup('step69');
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
