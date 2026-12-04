/**
 * Step 12: opening balances (old fee dues), bank accounts printed on challans, paper layout.
 *
 *   node src/scripts/addStep12.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep12.js --apply    -> full backup, then the changes
 *
 * Creates fee_opening_balances; adds finance_accounts.on_challan and exam_question_papers.layout.
 * Data: the default bank account of each campus is marked "printed on challans" (what challans
 * showed until now). Needs steps 6, 7 and 9. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, FeeOpeningBalance } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;
const hasColumn = async (t, c) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c })).n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  for (const t of ['fee_challans', 'finance_accounts', 'exam_question_papers']) {
    if (!(await hasTable(t))) throw new Error(`Table ${t} is missing: run the earlier steps first`);
  }
  const todo = [];
  if (await hasTable('fee_opening_balances')) console.log('already there, skipped: table fee_opening_balances');
  else todo.push({ label: 'create table fee_opening_balances', run: () => FeeOpeningBalance.sync() });
  if (await hasColumn('finance_accounts', 'on_challan')) console.log('already there, skipped: finance_accounts.on_challan');
  else {
    todo.push({ label: 'add finance_accounts.on_challan', run: () => sequelize.query('ALTER TABLE `finance_accounts` ADD COLUMN `on_challan` TINYINT(1) NOT NULL DEFAULT 0') });
    todo.push({
      label: "mark each campus's default bank account as printed on challans",
      run: () => sequelize.query(`UPDATE finance_accounts f JOIN (
        SELECT campus_id, SUBSTRING_INDEX(GROUP_CONCAT(id ORDER BY is_default DESC, id ASC), ',', 1) AS id
          FROM finance_accounts WHERE type = 'bank' AND is_active = 1 GROUP BY campus_id) d ON d.id = f.id
        SET f.on_challan = 1`),
    });
  }
  if (await hasColumn('exam_question_papers', 'layout')) console.log('already there, skipped: exam_question_papers.layout');
  else todo.push({ label: 'add exam_question_papers.layout', run: () => sequelize.query("ALTER TABLE `exam_question_papers` ADD COLUMN `layout` VARCHAR(20) NOT NULL DEFAULT 'together'") });

  if (!todo.length) {
    console.log('\nNothing to do: step 12 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('\nWould do:');
  for (const s of todo) console.log(`  - ${s.label}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step12');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const s of todo) { await s.run(); console.log(`done: ${s.label}`); }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nSteps printed as "done" above were applied; nothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
