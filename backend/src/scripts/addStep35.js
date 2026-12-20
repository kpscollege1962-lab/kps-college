/**
 * Step 35: more printouts and the school's own documents on Cards & certificates → Printouts.
 *
 *   node src/scripts/addStep35.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep35.js --apply    -> full backup, then the change
 *
 * - card_templates.kind gets more values: document (a form / letter / slip the school designs and
 *   prints for chosen students or staff) and the new printouts fee_challan, fee_receipt, payslip,
 *   clearance_slip, answer_cover, date_sheet.
 * - card_template_uses.purpose gets the same new printouts (which design each one uses).
 *   Existing templates and choices are not touched. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { TEMPLATE_KINDS, PRINTOUT_KINDS } = require('../constants/cardKinds');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const columnType = async (t, c) => (await one(
  'SELECT COLUMN_TYPE AS type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c },
))?.type ?? null;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const kindType = await columnType('card_templates', 'kind');
  const useType = await columnType('card_template_uses', 'purpose');
  if (!kindType || !useType) throw new Error('Tables card_templates / card_template_uses are missing: run steps 19 and 20 first.');
  const missingKinds = TEMPLATE_KINDS.filter((k) => !String(kindType).includes(`'${k}'`));
  const missingUses = PRINTOUT_KINDS.filter((k) => !String(useType).includes(`'${k}'`));
  if (!missingKinds.length && !missingUses.length) {
    console.log('Nothing to do: step 35 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  if (missingKinds.length) console.log(`  - card_templates.kind: add ${missingKinds.join(', ')}`);
  if (missingUses.length) console.log(`  - card_template_uses.purpose: add ${missingUses.join(', ')}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step35');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  if (missingKinds.length) {
    const list = TEMPLATE_KINDS.map((k) => `'${k}'`).join(', ');
    await sequelize.query(`ALTER TABLE card_templates MODIFY COLUMN kind ENUM(${list}) NOT NULL DEFAULT 'other'`);
    console.log(`done: card_templates.kind now ${list}`);
  }
  if (missingUses.length) {
    const list = PRINTOUT_KINDS.map((k) => `'${k}'`).join(', ');
    await sequelize.query(`ALTER TABLE card_template_uses MODIFY COLUMN purpose ENUM(${list}) NOT NULL`);
    console.log(`done: card_template_uses.purpose now ${list}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
