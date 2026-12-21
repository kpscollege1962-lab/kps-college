/**
 * Step 41: ready-made designs are the default for every printout (Cards & certificates).
 *
 *   node src/scripts/addStep41.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep41.js --apply    -> full backup, then the change
 *
 * Until now a card_template_uses row with template_id NULL meant "nothing chosen" (the old
 * built-in layout was the default). From now on NULL means "the built-in layout, chosen on
 * purpose" and no row means the ready-made design. This removes the old NULL rows so those
 * printouts use the ready-made designs like every other one. Rows with a design are kept.
 * Data only (no table change). Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [rows] = await sequelize.query(`SELECT u.id, u.purpose, c.name AS campus
    FROM card_template_uses u LEFT JOIN campuses c ON c.id = u.campus_id WHERE u.template_id IS NULL ORDER BY c.name, u.purpose`);
  if (!rows.length) {
    console.log('Nothing to do: step 41 is already in place.');
    await sequelize.close();
    return;
  }
  console.log(`Would do: these printouts go from the old built-in layout to the ready-made design:\n${rows.map((r) => `  - ${r.campus}: ${r.purpose}`).join('\n')}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step41');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query('DELETE FROM card_template_uses WHERE template_id IS NULL');
  console.log(`done: ${rows.length} printout choice(s) set back to the ready-made design`);
  console.log('\nFinished.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
