/**
 * Step 18: the public website (announcements, gallery, page text).
 *
 *   node src/scripts/addStep18.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep18.js --apply    -> full backup, then the changes
 *
 * Creates the tables website_announcements, website_gallery_photos and website_content.
 * No existing data is changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, WebsiteAnnouncement, WebsiteGalleryPhoto, WebsiteContent } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const one = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0][0];
const hasTable = async (t) => Number((await one('SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = :t', { t })).n) > 0;

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const todo = [];
  for (const M of [WebsiteAnnouncement, WebsiteGalleryPhoto, WebsiteContent]) {
    if (await hasTable(M.getTableName())) console.log(`already there, skipped: table ${M.getTableName()}`);
    else todo.push({ label: `create table ${M.getTableName()}`, run: () => M.sync() });
  }
  if (!todo.length) {
    console.log('\nNothing to do: step 18 is already in place.');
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
  const { file, size } = backup('step18');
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
