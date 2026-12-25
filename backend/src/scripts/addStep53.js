/**
 * Step 53: the school stamp next to the Principal's digital signature.
 *
 *   node src/scripts/addStep53.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep53.js --apply    -> full backup, then the change
 *
 * - new table campus_stamps: the stamp of each campus, uploaded by its Principal (Settings)
 * - doc_signatures.stamp: a copy of the stamp on what the Principal signed
 * Needs step 52. Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, CampusStamp } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};
const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', { replacements: [t, c] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  if (!(await hasTable('doc_signatures'))) throw new Error('Run step 52 first (addStep52.js)');
  const todo = [];
  if (!(await hasTable('campus_stamps'))) todo.push('table');
  if (!(await hasColumn('doc_signatures', 'stamp'))) todo.push('column');
  if (!todo.length) {
    console.log('Nothing to do: step 53 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  if (todo.includes('table')) console.log('  - new table campus_stamps (the school stamp of each campus)');
  if (todo.includes('column')) console.log('  - doc_signatures.stamp (the stamp copied when the Principal signs)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step53');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  if (todo.includes('table')) {
    await CampusStamp.sync();
    console.log('done: new table campus_stamps');
  }
  if (todo.includes('column')) {
    await sequelize.query('ALTER TABLE doc_signatures ADD COLUMN stamp MEDIUMTEXT NULL AFTER image');
    console.log('done: doc_signatures.stamp');
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
