/**
 * Step 30: the library and the Librarian role.
 *
 *   node src/scripts/addStep30.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep30.js --apply    -> full backup, then the changes
 *
 * - roles: a new campus role LIBRARIAN ("Librarian").
 * - library_books (titles), library_copies (each copy, accession no unique per campus),
 *   library_loans (books lent to students / staff, returns, fines), library_settings (rules per
 *   campus: loan days, limits, fine per day, grace days, renewals).
 * Nothing existing is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, Role, LibraryBook, LibraryCopy, LibraryLoan, LibrarySetting } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasTable = async (t) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?', { replacements: [t] });
  return Number(rows[0].n) > 0;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  if (!(await Role.findOne({ where: { name: 'LIBRARIAN' } }))) {
    todo.push(['role LIBRARIAN (Librarian, campus role)', () => Role.create({ name: 'LIBRARIAN', label: 'Librarian', layer: 'campus', is_active: 1 })]);
  }
  // order matters: copies need books, loans need copies
  for (const [table, model] of [['library_books', LibraryBook], ['library_copies', LibraryCopy], ['library_loans', LibraryLoan], ['library_settings', LibrarySetting]]) {
    if (!(await hasTable(table))) todo.push([`new table ${table}`, () => model.sync()]);
  }
  if (!todo.length) {
    console.log('Nothing to do: step 30 is already in place.');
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
  const { file, size } = backup('step30');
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
