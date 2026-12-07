/**
 * Step 20: printout designs in Cards & certificates (admit card, result card, fee card, roll slip).
 *
 *   node src/scripts/addStep20.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep20.js --apply    -> full backup, then the changes
 *
 * - card_templates.kind gets four more values: admit_card, result_card, fee_card, roll_slip.
 * - creates the table card_template_uses (which design each campus prints for each printout).
 * No existing data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, CardTemplateUse } = require('../models');
const { TEMPLATE_KINDS } = require('../constants/cardKinds');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const columnType = async (t, c) => (await one(
  'SELECT COLUMN_TYPE AS type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c },
))?.type ?? null;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];

  if (!(await hasTable('card_templates'))) throw new Error('Table card_templates is missing: run step 19 (addStep19.js) first.');
  const kindType = await columnType('card_templates', 'kind');
  const missing = TEMPLATE_KINDS.filter((k) => !String(kindType).includes(`'${k}'`));
  if (missing.length) {
    const list = TEMPLATE_KINDS.map((k) => `'${k}'`).join(',');
    todo.push({
      label: `card_templates.kind: add ${missing.join(', ')}`,
      run: () => sequelize.query(`ALTER TABLE card_templates MODIFY COLUMN kind ENUM(${list}) NOT NULL DEFAULT 'other'`),
    });
  } else console.log('already there, skipped: card_templates.kind values');

  if (await hasTable('card_template_uses')) console.log('already there, skipped: table card_template_uses');
  else todo.push({ label: 'create table card_template_uses', run: () => CardTemplateUse.sync() });

  if (!todo.length) {
    console.log('\nNothing to do: step 20 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('\nWould do:');
  for (const t of todo) console.log(`  - ${t.label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step20');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const t of todo) { await t.run(); console.log(`done: ${t.label}`); }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were made; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
