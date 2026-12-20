/**
 * Step 36: website announcements also go to the people's portal accounts.
 *
 *   node src/scripts/addStep36.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep36.js --apply    -> full backup, then the change
 *
 * - website_announcements.portal_notice_id: the portal notice (portal_notices) made from the
 *   announcement for everyone / students / staff ("Also show in the school portal"); NULL = only
 *   on the website. Removing the notice clears the link (ON DELETE SET NULL). Existing
 *   announcements are not changed. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const [cols] = await sequelize.query("SHOW COLUMNS FROM website_announcements LIKE 'portal_notice_id'");
  if (cols.length) {
    console.log('Nothing to do: step 36 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:\n  - website_announcements.portal_notice_id (the portal notice made from the announcement)');
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step36');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.query(`ALTER TABLE website_announcements
    ADD COLUMN portal_notice_id INT UNSIGNED NULL AFTER is_published,
    ADD CONSTRAINT fk_web_ann_portal_notice FOREIGN KEY (portal_notice_id) REFERENCES portal_notices (id) ON DELETE SET NULL ON UPDATE CASCADE`);
  console.log('done: website_announcements.portal_notice_id');
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
