/**
 * Step 58: school leaving certificates print the real date of leaving.
 *
 *   node src/scripts/addStep58.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep58.js --apply    -> full backup, then the change
 *
 * Saved leaving certificate designs (kind certificate, name "leaving" / SLC) made from the
 * ready-made design print "{issue_date}" next to "Date of leaving". That value becomes
 * "{leaving_date}" (the day the student was marked Left school / Transferred; the issue date when
 * the certificate is issued before that). Only that one text is changed; nothing else in the design.
 * Certificates already issued keep the copy they were issued with. Safe to re-run.
 */
require('dotenv').config();
const { Op } = require('sequelize');
const { sequelize, CardTemplate } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const fix = (design) => {
  let changed = 0;
  for (const side of design.sides ?? []) {
    const els = side.elements ?? [];
    els.forEach((e, i) => {
      if (e.type !== 'text' || !/date of leaving/i.test(e.text?.content ?? '')) return;
      const next = els.slice(i + 1).find((x) => x.type === 'text');
      if (next && String(next.text?.content ?? '').trim() === '{issue_date}') {
        next.text.content = '{leaving_date}';
        changed += 1;
      }
    });
  }
  return changed;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const list = await CardTemplate.findAll({ attributes: ['id', 'campus_id', 'name', 'kind', 'design'], where: { kind: 'certificate', [Op.or]: [{ name: { [Op.like]: '%leaving%' } }, { name: { [Op.like]: '%SLC%' } }] } });
  const todo = [];
  for (const t of list) {
    const design = typeof t.design === 'string' ? JSON.parse(t.design) : JSON.parse(JSON.stringify(t.design));
    const n = fix(design);
    if (n) todo.push({ t, design, n });
  }
  if (!todo.length) {
    console.log('Nothing to do: step 58 is already in place (no leaving certificate prints the issue date as the date of leaving).');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  for (const x of todo) console.log(`  - template ${x.t.id} "${x.t.name}" (campus ${x.t.campus_id ?? 'both'}): Date of leaving {issue_date} -> {leaving_date}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step58');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const x of todo) {
    await x.t.update({ design: typeof x.t.design === 'string' ? JSON.stringify(x.design) : x.design });
    console.log(`done: template ${x.t.id}`);
  }
  await sequelize.close();
};

main().catch(async (e) => { console.error(e); await sequelize.close(); process.exit(1); });
