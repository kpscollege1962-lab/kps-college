/**
 * Step 68: saved designs get boxes for the digital signatures.
 *
 *   node src/scripts/addStep68.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep68.js --apply    -> full backup, then the change
 *
 * A Digital signature (step 66) prints only where a design has a signature picture
 * ({sign_form_master}, {sign_exam_controller}, {sign_principal}, {sign_accountant},
 * {sign_received_by}, {stamp}). Designs saved before step 66 (e.g. the Male Campus DMC, template 12)
 * have the signature LINE and its label ("Form master", "Controller of Examinations", "Principal",
 * "Accountant") but no picture, so a saved signature never printed on them.
 *
 * For every saved design of a signed kind: each such label (with or without a line above it) that has
 * no signature picture of its own gets one just above the line (like the ready-made designs: 3 mm in
 * from each side, 10 mm high, smaller when the space above is tight), and "Principal" gets the school
 * stamp beside it. A DMC design with Form master + Controller lines but no Principal line gets a
 * Principal line in the middle (same look as the other labels) when that space is free. Nothing is
 * added where it would cover another text, table or picture: those are listed. Nothing else in a
 * design changes; in Manual mode the new boxes print nothing. Safe to re-run.
 */
require('dotenv').config();
const { sequelize, CardTemplate } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

// label -> picture, and the kinds that print it
const LINES = [
  { key: 'form_master', re: /^(form master|class teacher|class in-?charge)$/i, src: '{sign_form_master}', kinds: ['result_card'] },
  { key: 'exam_controller', re: /^controller of exam(ination)?s?$/i, src: '{sign_exam_controller}', kinds: ['result_card', 'admit_card', 'date_sheet'] },
  { key: 'principal', re: /^(principal|principal \/ campus admin|campus admin|headmaster|headmistress)$/i, src: '{sign_principal}', stamp: true, kinds: ['result_card', 'admit_card', 'date_sheet', 'certificate', 'clearance_slip'] },
  { key: 'accountant', re: /^(accountant|accounts office|accounts officer)$/i, src: '{sign_accountant}', kinds: ['fee_challan', 'fee_card', 'clearance_slip'] },
  { key: 'received_by', re: /^(received by|cashier|accountant)$/i, src: '{sign_received_by}', kinds: ['fee_receipt'] },
];
const KINDS = [...new Set(LINES.flatMap((l) => l.kinds))];

let n = 0;
const uid = () => `s68${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const base = (type, x, y, w, h, over = {}) => ({
  id: uid(), type, x: r1(x), y: r1(y), w: r1(w), h: r1(h), rotate: 0, opacity: 1, hidden: false, locked: false, fill: '', stroke: '', strokeWidth: 0, radius: 0, ...over,
});
const r1 = (v) => Math.round(v * 10) / 10;
const img = (src, x, y, w, h, over = {}) => base('image', x, y, w, h, { src, fit: 'contain', ...over });

const plain = (e) => String(e.text?.content ?? '').replace(/\s+/g, ' ').trim();
const box = (e) => ({ x1: e.x, y1: e.y, x2: e.x + e.w, y2: e.y + (e.h || 0.25) });
const hits = (a, b) => a.x1 < b.x2 - 0.2 && b.x1 < a.x2 - 0.2 && a.y1 < b.y2 - 0.2 && b.y1 < a.y2 - 0.2;
const holds = (outer, inner) => outer.x1 <= inner.x1 && outer.y1 <= inner.y1 && outer.x2 >= inner.x2 && outer.y2 >= inner.y2;

// what a new box may not cover: texts, tables, pictures, photos, QR codes, lines; a frame / band
// (shape or picture) that holds the whole box is the background and does not count
const blockers = (els, rect, skip) => els.filter((e) => {
  if (e.hidden || skip.has(e)) return false;
  const b = box(e);
  if (!hits(b, rect)) return false;
  if ((e.type === 'shape' && e.shape !== 'line') || e.type === 'image') return !holds(b, rect);
  return true;
});

// the line drawn just above a label (the signature line), if any
const lineOf = (els, label) => els.find((e) => e.type === 'shape' && e.shape === 'line' && !e.hidden
  && Math.abs(e.y - label.y) <= 2.5 && e.x < label.x + label.w && label.x < e.x + e.w);

// a signature picture over a line at y (anchor): 10 mm high, down to 6 when the space is tight
const fitPicture = (els, src, x, w, anchor, skip) => {
  for (const h of [10, 9, 8, 7, 6]) {
    const p = img(src, x + 3, anchor - h - 0.5, w - 6, h);
    if (!blockers(els, box(p), skip).length) return p;
  }
  return null;
};

const fitStamp = (els, cx, anchor, skip) => {
  for (const s of [20, 18, 16, 14, 12]) {
    const p = img('{stamp}', cx - s / 2, anchor - s + 2, s, s, { opacity: 0.9, rotate: -8 });
    if (!blockers(els, box(p), skip).length) return p;
  }
  return null;
};

const fix = (design, kind) => {
  const done = [];
  const missed = [];
  for (const side of design.sides ?? []) {
    const els = side.elements ?? [];
    const has = (src) => els.some((e) => e.type === 'image' && e.src === src && !e.hidden);
    const labels = els.filter((e) => e.type === 'text' && !e.hidden && plain(e).length <= 40);
    const found = {};
    for (const spec of LINES.filter((l) => l.kinds.includes(kind))) {
      const label = labels.find((e) => spec.re.test(plain(e)));
      if (!label) continue;
      found[spec.key] = label;
      const line = lineOf(els, label);
      const anchor = line ? line.y : label.y;
      const skip = new Set([label, line].filter(Boolean));
      if (!has(spec.src)) {
        const p = label.w >= 18 ? fitPicture(els, spec.src, label.x, label.w, anchor, skip) : null;
        if (p) { els.push(p); skip.add(p); done.push(`${plain(label)}: signature box`); } else missed.push(`${plain(label)}: no free space above the line for the signature`);
      }
      if (spec.stamp && !has('{stamp}')) {
        const s = fitStamp(els, label.x + label.w / 2, anchor, skip);
        if (s) { els.push(s); done.push(`${plain(label)}: stamp`); } else missed.push(`${plain(label)}: no free space for the stamp`);
      }
    }
    // DMC: Form master + Controller but no Principal line -> one in the middle
    if (kind === 'result_card' && found.form_master && found.exam_controller && !found.principal) {
      const a = found.form_master;
      const b = found.exam_controller;
      const w = Math.min(a.w, b.w);
      const x = (a.x + a.w / 2 + b.x + b.w / 2) / 2 - w / 2;
      const la = lineOf(els, a);
      const anchor = la ? la.y : a.y;
      const label = base('text', x, a.y, w, a.h, { text: { ...a.text, content: 'Principal' } });
      const line = la ? { ...la, id: uid(), x: r1(x), w: r1(w) } : null;
      const area = { x1: x, y1: anchor - 6.5, x2: x + w, y2: a.y + a.h };
      if (x > a.x + a.w && x + w < b.x && !blockers(els, area, new Set()).length) {
        els.push(...[line, label].filter(Boolean));
        const skip = new Set([label, line].filter(Boolean));
        const p = fitPicture(els, '{sign_principal}', x, w, anchor, skip);
        if (p) { els.push(p); skip.add(p); }
        const s = !has('{stamp}') ? fitStamp(els, x + w / 2, anchor, skip) : null;
        if (s) els.push(s);
        done.push(`Principal: new line between Form master and Controller${p ? ' + signature box' : ''}${s ? ' + stamp' : ''}`);
      } else missed.push('Principal: no free space for a Principal line between Form master and Controller');
    }
  }
  return { done, missed };
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const list = await CardTemplate.findAll({ attributes: ['id', 'campus_id', 'name', 'kind', 'design'], where: { kind: KINDS } });
  const todo = [];
  const report = [];
  for (const t of list) {
    const design = typeof t.design === 'string' ? JSON.parse(t.design) : JSON.parse(JSON.stringify(t.design));
    const { done, missed } = fix(design, t.kind);
    const name = `template ${t.id} "${t.name}" (${t.kind}, campus ${t.campus_id ?? 'both'})`;
    if (done.length) todo.push({ t, design, done, name });
    if (missed.length) report.push(`  - ${name}: ${missed.join('; ')}`);
  }
  if (todo.length) {
    console.log('Would do:');
    for (const x of todo) console.log(`  - ${x.name}: ${x.done.join(', ')}`);
  } else console.log('Nothing to add: every saved design already has its signature boxes.');
  if (report.length) console.log(`\nLeft as they are (add these in the designer by hand):\n${report.join('\n')}`);
  if (!todo.length || !APPLY) {
    if (todo.length) console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step68');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  for (const x of todo) {
    await x.t.update({ design: typeof x.t.design === 'string' ? JSON.stringify(x.design) : x.design });
    console.log(`  saved ${x.name}`);
  }
  console.log('\nStep 68 done.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('Step 68 failed:', err.message);
  await sequelize.close();
  process.exit(1);
});
