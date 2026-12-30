/**
 * Step 66: signing per campus and document, Manual (signed by hand on paper) or Digital (the saved
 * signatures print by themselves).
 *
 *   node src/scripts/addStep66.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep66.js --apply    -> full backup, then the change
 *
 * - campuses.signing_modes TEXT NULL: JSON { dmc, certificate, exam_papers, fee_papers }, each
 *   'manual' | 'digital'. NULL = every document Manual. Set in Settings → Campus settings → Signatures.
 * Nothing else changes (signatures given before stay in doc_signatures). Safe to re-run.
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
  if (await hasColumn('campuses', 'signing_modes')) {
    console.log('Nothing to do: step 66 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - campuses.signing_modes (Manual / Digital signing per document, every document Manual to start)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step66');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('ALTER TABLE campuses ADD COLUMN signing_modes TEXT NULL AFTER timetable_print');
  console.log('done: campuses.signing_modes');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
