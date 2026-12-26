/**
 * Step 56: pass PERCENTAGE per exam paper (date sheet) instead of pass marks.
 *
 *   node src/scripts/addStep56.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep56.js --apply    -> full backup, then the change
 *
 * - exam_papers.pass_percent DECIMAL(5,2) NULL: the paper's own pass % (NULL = the exam's pass %).
 *   Pass marks = pass % of the paper's total, rounded up to whole marks (as before).
 * - papers that had their own pass marks get the same rule as a percentage
 *   (60 of 100 -> 60%), then pass_marks is emptied (no longer used).
 * Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const hasColumn = async (t, c) => {
  const [rows] = await sequelize.query('SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', { replacements: [t, c] });
  return Number(rows[0].n) > 0;
};
const round2 = (n) => Math.round(n * 100) / 100;
const passOf = (total, pct) => Math.ceil(round2((total * pct) / 100));

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const addColumn = !(await hasColumn('exam_papers', 'pass_percent'));
  const [own] = await sequelize.query('SELECT id, exam_id, class_group_id, subject_id, total_marks, pass_marks FROM exam_papers WHERE pass_marks IS NOT NULL');
  const moves = own.map((p) => {
    const total = Number(p.total_marks);
    const pct = total > 0 ? Math.min(100, round2((Number(p.pass_marks) / total) * 100)) : null;
    return { ...p, total, pct, after: pct === null ? null : passOf(total, pct) };
  });
  if (!addColumn && !moves.length) {
    console.log('Nothing to do: step 56 is already in place.');
    await sequelize.close();
    return;
  }
  console.log('Would do:');
  if (addColumn) console.log('  - exam_papers.pass_percent (a paper\'s own pass %, NULL = the exam\'s pass %)');
  if (moves.length) {
    console.log(`  - turn the own pass marks of ${moves.length} paper(s) into a pass %:`);
    for (const m of moves) {
      console.log(`      paper ${m.id} (exam ${m.exam_id}): ${Number(m.pass_marks)} of ${m.total} -> ${m.pct}%  (pass marks then ${m.after}${m.after !== Number(m.pass_marks) ? '  <-- differs, check' : ''})`);
    }
  }
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step56');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  if (addColumn) {
    await sequelize.query('ALTER TABLE exam_papers ADD COLUMN pass_percent DECIMAL(5,2) NULL AFTER pass_marks');
    console.log('done: exam_papers.pass_percent');
  }
  await sequelize.transaction(async (transaction) => {
    for (const m of moves) {
      if (m.pct === null) continue;
      await sequelize.query('UPDATE exam_papers SET pass_percent = ?, pass_marks = NULL WHERE id = ?', { replacements: [m.pct, m.id], transaction });
    }
  });
  if (moves.length) console.log(`done: ${moves.filter((m) => m.pct !== null).length} paper(s) now have a pass %`);
  await sequelize.close();
};

main().catch(async (e) => { console.error(e); await sequelize.close(); process.exit(1); });
