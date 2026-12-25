/**
 * Step 54: DMCs signed by the form master (per section) + the Controller of Examinations, issued
 * after approval; the Super Admin may sign any line with someone's saved signature.
 *
 *   node src/scripts/addStep54.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep54.js --apply    -> full backup, then the change
 *
 * - doc_signatures.section_id: the section a form master signed for (NULL = whole class)
 * - doc_signatures.applied_by: the Super Admin who put someone's signature on the line
 * - new table dmc_issues: Issue (Controller) -> approval (Campus Admin / Principal / Super Admin)
 * - DMC signatures from step 52 (Controller + Principal for a whole class) are cancelled: the lines
 *   are now Form master + Controller, so those classes are signed again.
 * Needs steps 52 + 53. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, DmcIssue } = require('../models');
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
  if (!(await hasColumn('doc_signatures', 'stamp'))) throw new Error('Run steps 52 and 53 first (addStep52.js, addStep53.js)');
  const todo = [];
  if (!(await hasColumn('doc_signatures', 'section_id'))) todo.push('section');
  if (!(await hasColumn('doc_signatures', 'applied_by'))) todo.push('applied');
  if (!(await hasTable('dmc_issues'))) todo.push('table');
  const [[old]] = await sequelize.query("SELECT COUNT(*) AS n FROM doc_signatures WHERE doc_type = 'dmc' AND voided_at IS NULL AND slot = 'principal'");
  if (Number(old.n)) todo.push('void');
  if (!todo.length) {
    console.log('Nothing to do: step 54 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  if (todo.includes('section')) console.log('  - doc_signatures.section_id (the section a form master signs for)');
  if (todo.includes('applied')) console.log('  - doc_signatures.applied_by (Super Admin signing with someone\'s signature)');
  if (todo.includes('table')) console.log('  - new table dmc_issues (Issue -> approval of the DMCs of a class)');
  if (todo.includes('void')) console.log(`  - cancel ${old.n} DMC Principal signature(s) of the old layout (DMCs are now signed by the form master + Controller)`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step54');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  if (todo.includes('section')) {
    await sequelize.query('ALTER TABLE doc_signatures ADD COLUMN section_id INT UNSIGNED NULL AFTER card_issue_id, ADD CONSTRAINT fk_doc_signature_section FOREIGN KEY (section_id) REFERENCES sections (id) ON DELETE CASCADE ON UPDATE CASCADE');
    console.log('done: doc_signatures.section_id');
  }
  if (todo.includes('applied')) {
    await sequelize.query('ALTER TABLE doc_signatures ADD COLUMN applied_by INT UNSIGNED NULL AFTER signer_name, ADD CONSTRAINT fk_doc_signature_applied FOREIGN KEY (applied_by) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE');
    console.log('done: doc_signatures.applied_by');
  }
  if (todo.includes('table')) {
    await DmcIssue.sync();
    console.log('done: new table dmc_issues');
  }
  if (todo.includes('void')) {
    await sequelize.query("UPDATE doc_signatures SET voided_at = NOW(), void_reason = 'DMC lines changed: form master + Controller' WHERE doc_type = 'dmc' AND voided_at IS NULL AND slot = 'principal'");
    console.log('done: old DMC Principal signatures cancelled');
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
