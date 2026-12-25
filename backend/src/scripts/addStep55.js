/**
 * Step 55: one-time fee heads (fines).
 *
 *   node src/scripts/addStep55.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep55.js --apply    -> full backup, then the change
 *
 * - fee_heads.frequency gets 'once' (charged on the next challan only, never fetched again)
 * - student_fee_items.charged_challan_id: the challan that charged a student's one-time amount
 *   (NULL = still to be charged; cancelling that challan frees it again)
 * - every fee head of the Fines category becomes one-time (fines are always one-time)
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
const columnType = async (t, c) => {
  const [rows] = await sequelize.query('SELECT COLUMN_TYPE AS type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', { replacements: [t, c] });
  return rows[0]?.type ?? '';
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await columnType('fee_heads', 'frequency')).includes("'once'")) todo.push('enum');
  if (!(await hasColumn('student_fee_items', 'charged_challan_id'))) todo.push('charged');
  const [fines] = await sequelize.query("SELECT id, campus_id, name FROM fee_heads WHERE category = 'fines' AND frequency <> 'once'");
  if (fines.length) todo.push('fines');
  if (!todo.length) {
    console.log('Nothing to do: step 55 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  if (todo.includes('enum')) console.log("  - fee_heads.frequency: add 'once' (one-time: charged on the next challan only)");
  if (todo.includes('charged')) console.log('  - student_fee_items.charged_challan_id (which challan charged a one-time amount)');
  if (todo.includes('fines')) {
    console.log(`  - make ${fines.length} Fines fee head(s) one-time:`);
    for (const f of fines) console.log(`      campus ${f.campus_id}: ${f.name}`);
  }
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step55');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  if (todo.includes('enum')) {
    await sequelize.query("ALTER TABLE fee_heads MODIFY COLUMN frequency ENUM('monthly','yearly','once') NOT NULL DEFAULT 'monthly'");
    console.log("done: fee_heads.frequency has 'once'");
  }
  if (todo.includes('charged')) {
    await sequelize.query('ALTER TABLE student_fee_items ADD COLUMN charged_challan_id INT UNSIGNED NULL AFTER note, ADD CONSTRAINT fk_student_fee_item_challan FOREIGN KEY (charged_challan_id) REFERENCES fee_challans (id) ON DELETE SET NULL ON UPDATE CASCADE');
    console.log('done: student_fee_items.charged_challan_id');
  }
  if (todo.includes('fines') || todo.includes('enum')) {
    const [r] = await sequelize.query("UPDATE fee_heads SET frequency = 'once' WHERE category = 'fines'");
    console.log(`done: Fines fee heads are one-time (${r.affectedRows ?? 0} changed)`);
  }
  await sequelize.close();
};

main().catch(async (e) => { console.error(e); await sequelize.close(); process.exit(1); });
