/**
 * Step 70: categories for the school's own documents (Cards & certificates -> Printouts).
 *
 *   node src/scripts/addStep70.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep70.js --apply    -> full backup, then the change
 *
 * - card_templates.category VARCHAR(60) NULL: the heading a document is listed under ("Letters",
 *   "Forms" …), chosen when the document is added (a new category or an existing one); NULL = none.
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
  if (!(await hasColumn('card_templates', 'category'))) {
    todo.push(['card_templates.category (the heading a school document is listed under on Printouts)',
      () => sequelize.query('ALTER TABLE card_templates ADD COLUMN category VARCHAR(60) NULL AFTER audience')]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 70 is already in place.');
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
  const { file, size } = backup('step70');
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
