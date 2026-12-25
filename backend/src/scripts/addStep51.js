/**
 * Step 51: remove the misspelt duplicate subject "C. Scinece" (the real one is Computer Science).
 *
 *   node src/scripts/addStep51.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep51.js --apply    -> full backup, then the change
 *
 * Removed only when it is used nowhere (timetable, date sheets, entry tests, assignments, course
 * content, questions, lecture record, syllabus): the same check as Delete on the Subjects page.
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize, Subject } = require('../models');
const { deleteSubject } = require('../modules/subjects/services/subjects.service');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const NAMES = ['C. Scinece'];

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const rows = await Subject.findAll({ where: { name: NAMES } });
  if (!rows.length) {
    console.log('Nothing to do: no subject named', NAMES.join(', '));
    await sequelize.close();
    return;
  }
  for (const s of rows) console.log(`  - #${s.id} ${s.name} (${s.used_for}): remove if used nowhere`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and remove it.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step51');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const s of rows) {
    try {
      await deleteSubject(s.id);
      console.log(`done: ${s.name} removed`);
    } catch (err) {
      console.log(`  - ${s.name} kept: ${err.message}`);
    }
  }
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
