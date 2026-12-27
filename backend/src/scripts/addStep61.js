/**
 * Step 61: the PRO role (Public Relations Officer).
 *
 *   node src/scripts/addStep61.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep61.js --apply    -> full backup, then the change
 *
 * - roles: a new campus role PRO ("PRO"): reads every record of the campus's students, changes
 *   nothing, sees nothing about staff (casl/roles/pro.abilities.js).
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, Role } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (await Role.findOne({ where: { name: 'PRO' } })) {
    console.log('Nothing to do: step 61 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - role PRO (PRO, campus role)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step61');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await Role.create({ name: 'PRO', label: 'PRO', layer: 'campus', is_active: 1 });
  console.log('done: role PRO (PRO, campus role)');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
