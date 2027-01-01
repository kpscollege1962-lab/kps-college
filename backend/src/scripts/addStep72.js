/**
 * Step 72: students who move to another campus at promotion.
 *
 *   node src/scripts/addStep72.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep72.js --apply    -> full backup, then the change
 *
 * - campuses.promotion_move TEXT NULL: JSON {toCampusId, who: 'boys' | 'girls' | 'all', level: null | n}
 *   (client, Jan 2027: the Female Campus runs Nursery to 10th, the Male Campus starts at 3rd, so the
 *   boys of the Female Campus go to the Male Campus when they reach its lowest class). NULL = no one
 *   moves. level NULL = automatic: the lowest class of the other campus. Set on the Promotion page.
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
  if (!(await hasColumn('campuses', 'promotion_move'))) {
    todo.push(['campuses.promotion_move (who moves to which campus at promotion)',
      () => sequelize.query('ALTER TABLE campuses ADD COLUMN promotion_move TEXT NULL')]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 72 is already in place.');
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
  const { file, size } = backup('step72');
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
