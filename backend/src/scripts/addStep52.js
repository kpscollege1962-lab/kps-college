/**
 * Step 52: digital signatures on DMCs and certificates.
 *
 *   node src/scripts/addStep52.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep52.js --apply    -> full backup, then the change
 *
 * - new table user_signatures: a signer's own signature (Principal, Controller of Examinations),
 *   drawn or uploaded in Settings
 * - new table doc_signatures: who signed the results of a class (DMCs) or an issue of
 *   certificates, when, a copy of the signature and a fingerprint (SHA-256) of what was signed;
 *   cancelled, never deleted
 * - new table dmc_codes: the check number printed with a QR code on a signed DMC (/verify/<code>)
 *   and the result as it was signed
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, UserSignature, DocSignature, DmcCode } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const TABLES = [
  ['user_signatures', UserSignature, "a signer's own signature"],
  ['doc_signatures', DocSignature, 'signatures on DMCs / certificates'],
  ['dmc_codes', DmcCode, 'check numbers of signed DMCs'],
];

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  for (const t of TABLES) if (!(await hasTable(t[0]))) todo.push(t);
  if (!todo.length) {
    console.log('Nothing to do: step 52 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  for (const [name, , what] of todo) console.log(`  - new table ${name} (${what})`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step52');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const [name, model] of todo) {
    await model.sync();
    console.log(`done: new table ${name}`);
  }
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing after this point was changed.`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
