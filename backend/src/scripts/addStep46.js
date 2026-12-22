/**
 * Step 46: clean up mixed-up subjects (exam and timetable subjects kept apart).
 *
 *   node src/scripts/addStep46.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep46.js --apply    -> full backup, then the change
 *
 * - MERGE duplicate exam subjects into the one name that stays (every row that points at the old
 *   subject is moved to the kept one, then the old subject is deleted):
 *     G.Viva   -> General Viva
 *     Islamiat -> Islamyat        (the exam-only copy of the timetable subject)
 *   Refused (nothing changed) when a class of an exam would then have the same paper twice, or a
 *   table other than the date sheet / who-enters-the-marks points at the old subject.
 * - DELETE subjects marked "timetable + exams" that are used NOWHERE (no timetable slot, no exam
 *   paper, nothing else): Maths, Nzira, Urdu B. A subject still used anywhere is kept and listed.
 * Subjects are found by NAME (case ignored); a name not found is skipped. Safe to re-run.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');

const MERGES = [['G.Viva', 'General Viva'], ['Islamiat', 'Islamyat']];
const DELETES = ['Maths', 'Nzira', 'Urdu B'];

const q = (sql, replacements = {}, transaction = null) => sequelize.query(sql, { replacements, type: 'SELECT', transaction });
const run = (sql, replacements = {}, transaction = null) => sequelize.query(sql, { replacements, transaction });

const byName = async (name) => (await q('SELECT id, name, used_for FROM subjects WHERE LOWER(name) = LOWER(:name)', { name }))[0] ?? null;

// every column that points at subjects.id
const refColumns = async () => q(`SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.KEY_COLUMN_USAGE
  WHERE REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'subjects' AND REFERENCED_COLUMN_NAME = 'id'`);

const usesOf = async (cols, id) => {
  const out = [];
  for (const { t, c } of cols) {
    const [{ n }] = await q(`SELECT COUNT(*) AS n FROM \`${t}\` WHERE \`${c}\` = :id`, { id });
    if (Number(n)) out.push({ t, c, n: Number(n) });
  }
  return out;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const cols = await refColumns();
  const plan = [];
  const problems = [];

  for (const [fromName, intoName] of MERGES) {
    const from = await byName(fromName);
    const into = await byName(intoName);
    if (!from) { console.log(`- ${fromName}: not found (already merged?), skipped`); continue; }
    if (!into) { problems.push(`${fromName}: "${intoName}" not found, cannot merge`); continue; }
    if (from.used_for !== 'exam') { problems.push(`${fromName} is not an exam-only subject: not merged`); continue; }
    const uses = await usesOf(cols, from.id);
    const other = uses.filter((u) => !(u.t === 'exam_papers' && u.c === 'subject_id') && !(u.t === 'exam_paper_teachers' && u.c === 'subject_id'));
    if (other.length) { problems.push(`${fromName} is also used in ${other.map((u) => `${u.t}.${u.c} (${u.n})`).join(', ')}: not merged`); continue; }
    const clash = await q(`SELECT a.exam_id, cg.name AS cls FROM exam_papers a JOIN exam_papers b ON b.exam_id = a.exam_id AND b.class_group_id = a.class_group_id
      JOIN class_groups cg ON cg.id = a.class_group_id WHERE a.subject_id = :from AND b.subject_id = :into`, { from: from.id, into: into.id });
    if (clash.length) { problems.push(`${fromName}: ${clash.map((c) => `exam ${c.exam_id} class ${c.cls}`).join(', ')} already has ${intoName}: not merged`); continue; }
    const papers = uses.find((u) => u.t === 'exam_papers')?.n ?? 0;
    const markers = uses.find((u) => u.t === 'exam_paper_teachers')?.n ?? 0;
    plan.push({ kind: 'merge', from, into, label: `merge ${from.name} (#${from.id}) into ${into.name} (#${into.id}): ${papers} date sheet paper(s), ${markers} marker row(s) moved` });
  }

  for (const name of DELETES) {
    const s = await byName(name);
    if (!s) { console.log(`- ${name}: not found (already removed?), skipped`); continue; }
    if (s.used_for === 'exam') { problems.push(`${name} is an exam-only subject: not deleted`); continue; }
    const uses = await usesOf(cols, s.id);
    if (uses.length) { problems.push(`${name} is used (${uses.map((u) => `${u.t} ${u.n}`).join(', ')}): kept`); continue; }
    plan.push({ kind: 'delete', subject: s, label: `delete ${s.name} (#${s.id}, "${s.used_for}", used nowhere)` });
  }

  if (problems.length) console.log(`\nLeft as they are:\n${problems.map((p) => `  ! ${p}`).join('\n')}`);
  if (!plan.length) {
    console.log('\nNothing to do: step 46 is already in place.');
    await sequelize.close();
    return;
  }
  console.log(`\nWould do:\n${plan.map((p) => `  - ${p.label}`).join('\n')}`);
  if (!APPLY) {
    console.log('\nDry run only. Run again with --apply to back up and make this change.');
    await sequelize.close();
    return;
  }
  const { file, size } = backup('step46');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.transaction(async (transaction) => {
    for (const p of plan) {
      if (p.kind === 'merge') {
        // a section with a marker for both: the kept subject's marker wins
        await run(`DELETE a FROM exam_paper_teachers a JOIN exam_paper_teachers b ON b.section_id = a.section_id AND b.subject_id = :into
          WHERE a.subject_id = :from`, { from: p.from.id, into: p.into.id }, transaction);
        await run('UPDATE exam_paper_teachers SET subject_id = :into WHERE subject_id = :from', { from: p.from.id, into: p.into.id }, transaction);
        await run('UPDATE exam_papers SET subject_id = :into WHERE subject_id = :from', { from: p.from.id, into: p.into.id }, transaction);
        await run('DELETE FROM subjects WHERE id = :from', { from: p.from.id }, transaction);
      } else {
        await run('DELETE FROM subjects WHERE id = :id', { id: p.subject.id }, transaction);
      }
      console.log(`done: ${p.label}`);
    }
  });
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error('\nFAILED:', err.message);
  await sequelize.close();
  process.exit(1);
});
