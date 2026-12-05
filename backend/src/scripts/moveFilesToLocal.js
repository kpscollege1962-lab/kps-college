/**
 * Step 13: copies the pictures / files that are still on Cloudinary into the computer
 * (backend/src/public/uploads/...) and points the database at the local copies.
 *
 *   node src/scripts/moveFilesToLocal.js            -> DRY RUN (lists what would be copied)
 *   node src/scripts/moveFilesToLocal.js --apply    -> full backup, then downloads and updates
 *
 * New uploads already go to local storage (utils/localFiles.js); this only moves the old ones.
 * Needs internet while it runs. A file that cannot be downloaded is reported and left as it is
 * (it still works from Cloudinary); run again later to retry. Safe to re-run: local files
 * (/uploads/...) are skipped.
 *
 * A file Cloudinary answers 404 for no longer exists there (deleted): it can never be copied and
 * its link is already broken in the app. To remove those dead links from the database:
 *   node src/scripts/moveFilesToLocal.js --apply --clear-missing
 */
require('dotenv').config();
const path = require('path');
const { sequelize } = require('../models');
const { saveBuffer } = require('../utils/localFiles');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const CLEAR_MISSING = process.argv.includes('--clear-missing');

// [table, url column, public id column or null, local folder]
const COLUMNS = [
  ['users', 'profile_photo', null, 'profile-photos'],
  ['campuses', 'title_english_url', null, 'campus-branding'],
  ['campuses', 'title_urdu_url', null, 'campus-branding'],
  ['campuses', 'title_combined_url', null, 'campus-branding'],
  ['campuses', 'watermark_url', null, 'campus-branding'],
  ['campus_settings', 'logo_url', null, 'campus-branding'],
  ['school_settings', 'logo_url', null, 'campus-branding'],
  ['homeworks', 'attachment_url', 'attachment_public_id', 'homework/attachments'],
  ['homework_submissions', 'file_url', 'file_public_id', 'homework/submissions'],
  ['expenses', 'bill_url', null, 'finance/bills'],
  ['exam_paper_files', 'file_url', 'file_public_id', 'exams/papers'],
  ['exam_marks', 'answer_sheet_url', 'answer_sheet_public_id', 'exams/answer-sheets'],
  ['question_bank', 'image_url', 'image_public_id', 'exams/questions'],
  ['entry_test_applicants', 'photo_url', 'photo_public_id', 'admissions/applicants'],
];

const rows = async (sql, replacements) => (await sequelize.query(sql, { replacements }))[0];
const exists = async (t, c) => Number((await rows(
  'SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = :t AND column_name = :c', { t, c },
))[0].n) > 0;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Cloudinary answers 429 (too many requests) when its limit is reached: wait and try again.
const download = async (url) => {
  for (let attempt = 1; ; attempt += 1) {
    let res;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(120000) });
    } catch (err) {
      // slow or dropped connection: try again
      if (attempt < 3) { console.log(`  slow connection, trying again (${err.message})`); await wait(5000); continue; }
      throw err;
    }
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status === 404) { const e = new Error('HTTP 404'); e.missing = true; throw e; }
    if (res.status === 429 && attempt < 4) {
      console.log(`  Cloudinary is busy (429), waiting ${attempt * 20} s...`);
      await wait(attempt * 20000);
      continue;
    }
    throw new Error(res.status === 429 ? 'HTTP 429: Cloudinary limit reached, upload this picture again in the app' : `HTTP ${res.status}`);
  }
};

const main = async () => {
  console.log(APPLY ? 'APPLYING: copying Cloudinary files to this computer...\n' : 'DRY RUN: listing Cloudinary files. Nothing is changed.\n');
  const work = [];
  for (const [table, urlCol, idCol, folder] of COLUMNS) {
    if (!(await exists(table, urlCol))) { console.log(`skipped (no column): ${table}.${urlCol}`); continue; }
    const hasId = idCol && await exists(table, idCol);
    const found = await rows(
      `SELECT id, \`${urlCol}\` AS url FROM \`${table}\` WHERE \`${urlCol}\` LIKE '%res.cloudinary.com%'`,
    );
    if (found.length) console.log(`${table}.${urlCol}: ${found.length} file(s)`);
    for (const r of found) work.push({ table, urlCol, idCol: hasId ? idCol : null, folder, id: r.id, url: r.url });
  }
  if (!work.length) {
    console.log('\nNothing to do: no file is on Cloudinary any more.');
    await sequelize.close();
    return;
  }
  console.log(`\n${work.length} file(s) to copy.`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and copy them (needs internet).');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step13');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  let ok = 0;
  let failed = 0;
  let missing = 0;
  let cleared = 0;
  for (const w of work) {
    try {
      const buffer = await download(w.url);
      const saved = await saveBuffer(buffer, w.folder, { originalName: path.basename(new URL(w.url).pathname) });
      const sets = [`\`${w.urlCol}\` = :url`];
      if (w.idCol) sets.push(`\`${w.idCol}\` = :pid`);
      await sequelize.query(`UPDATE \`${w.table}\` SET ${sets.join(', ')} WHERE id = :id`, {
        replacements: { url: saved.secure_url, pid: saved.public_id, id: w.id },
      });
      ok += 1;
    } catch (err) {
      if (err.missing) {
        missing += 1;
        if (CLEAR_MISSING) {
          const sets = [`\`${w.urlCol}\` = NULL`];
          if (w.idCol) sets.push(`\`${w.idCol}\` = NULL`);
          try {
            await sequelize.query(`UPDATE \`${w.table}\` SET ${sets.join(', ')} WHERE id = :id`, { replacements: { id: w.id } });
            cleared += 1;
            console.log(`gone from Cloudinary, link removed: ${w.table} #${w.id}`);
          } catch {
            console.log(`gone from Cloudinary: ${w.table} #${w.id} (this link is required, left as it is)`);
          }
        } else {
          console.log(`gone from Cloudinary (deleted there, cannot be copied): ${w.table} #${w.id}`);
        }
        continue;
      }
      failed += 1;
      console.log(`could not copy ${w.table} #${w.id} (${err.message}): left on Cloudinary, run again to retry`);
    }
  }
  if (missing) {
    console.log(`\n${missing} file(s) no longer exist on Cloudinary (their links were already broken).`
      + (CLEAR_MISSING ? ` ${cleared} dead link(s) removed.` : ' To remove these dead links run:  node src/scripts/moveFilesToLocal.js --apply --clear-missing'));
  }
  console.log(`\nFinished: ${ok} copied, ${failed} not copied${failed ? ' (run this again later to retry, or upload those pictures again in the app)' : ''}.`);
  console.log('Keep backend/src/public/uploads/ in your backups: the files now live there.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
