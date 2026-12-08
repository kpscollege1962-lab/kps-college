/**
 * Step 25: the same role at more than one campus (e.g. an Accountant for both campuses).
 *
 *   node src/scripts/addStep25.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep25.js --apply    -> full backup, then the change
 *
 * - user_role_campuses had an extra UNIQUE key on (user_id, role_id), added long ago by Sequelize
 *   for the many-to-many association: it let a person hold a role at ONE campus only. It is
 *   dropped; the table's own key uq_user_role_campus (user_id, role_id, campus_id) stays, so a
 *   role is still given only once per campus.
 * No data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

// Unique keys of the table that are exactly (user_id, role_id), in any order, except the primary key.
const strayKeys = async () => {
  const [rows] = await sequelize.query('SHOW INDEX FROM user_role_campuses');
  const keys = new Map();
  for (const r of rows) {
    if (r.Key_name === 'PRIMARY' || Number(r.Non_unique) !== 0) continue;
    if (!keys.has(r.Key_name)) keys.set(r.Key_name, []);
    keys.get(r.Key_name).push(r.Column_name);
  }
  return [...keys].filter(([, cols]) => cols.length === 2 && cols.includes('user_id') && cols.includes('role_id')).map(([name]) => name);
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const keys = await strayKeys();
  if (!keys.length) {
    console.log('Nothing to do: step 25 is already in place (a role can be given at several campuses).');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  for (const k of keys) console.log(`  - drop the unique key ${k} (user_id, role_id) on user_role_campuses`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step25');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const k of keys) {
    await sequelize.query(`ALTER TABLE user_role_campuses DROP INDEX \`${k}\``);
    console.log(`done: dropped ${k}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were made; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
