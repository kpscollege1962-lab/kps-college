/**
 * Step 73: students wrongly put into the next session at promotion go back to their old session.
 *
 *   node src/scripts/addStep73.js            -> DRY RUN (changes nothing)
 *   node src/scripts/addStep73.js --apply    -> full backup, then the change
 *
 * Until 2 Jan 2027 "Promote students" put EVERY student below the percentage into the same class of
 * the next session, also the classes that had no papers in the exam (9th, 10th) and the students
 * without a result. The school's rule: only who FAILED the exam repeats the class in the next
 * session; a class that did not sit the exam, and a student whose marks are missing, stays in the
 * old session. For every student of these two groups (promotions.outcome 'stayed'):
 * - the enrollment of the next session is removed, with the own fee amounts copied there and its
 *   challans that never had a payment;
 * - the old enrollment is active again;
 * - the promotion row is removed: they were never promoted. (Without marks: enter the marks, then
 *   "Promote students".)
 * Left alone and listed: a student whose next-session enrollment has a payment or any other record,
 * was made by hand before the promotion, or who is active somewhere else.
 * Promoted, failed (repeating the class) and passed-out students are not touched. Safe to re-run.
 * Plain SQL only.
 */
require('dotenv').config();
const { sequelize } = require('../models');
const { backup } = require('./lib/dbBackup');

const APPLY = process.argv.includes('--apply');
const rowsOf = async (sql, replacements, transaction) => (await sequelize.query(sql, { replacements, transaction }))[0];
const count = async (sql, replacements) => Number((await rowsOf(sql, replacements))[0].n);

// records that keep an enrollment where it is
const RECORDS = [
  ['exam marks', 'exam_marks'], ['exam roll numbers', 'exam_candidates'], ['exam seats', 'exam_seats'],
  ['exam fines', 'exam_fines'], ['left out of an exam', 'exam_exclusions'], ['DMC numbers', 'dmc_codes'],
  ['class test marks', 'class_test_marks'], ['fee concessions', 'student_concessions'],
  ['old dues', 'fee_opening_balances'], ['fee clearance', 'fee_clearances'], ['homework hand-ins', 'homework_submissions'],
  ['library loans', 'library_loans'], ['requests', 'student_requests'], ['disciplinary records', 'discipline_records'],
  ['discipline clearance', 'discipline_clearances'],
];

const whyNot = async (r, challanIds) => {
  if (r.from_status !== 'completed') return `the old enrollment is "${r.from_status}"`;
  if (!r.to_id) return 'the enrollment of the next session is missing';
  if (r.by_hand) return 'was enrolled in the next session by hand before the promotion';
  const active = await count("SELECT COUNT(*) n FROM enrollments WHERE student_id = :s AND status = 'active' AND id NOT IN (:f, :t)",
    { s: r.student_id, f: r.from_id, t: r.to_id });
  if (active) return 'is active in another enrollment';
  const has = [];
  for (const [label, table] of RECORDS) {
    if (await count(`SELECT COUNT(*) n FROM ${table} WHERE enrollment_id = :t`, { t: r.to_id })) has.push(label);
  }
  if (await count(`SELECT COUNT(*) n FROM attendance_records x JOIN attendance_sessions a ON a.id = x.attendance_session_id
      WHERE x.student_id = :s AND a.campus_id = :c AND a.session_id = :ses`, { s: r.student_id, c: r.to_campus, ses: r.to_session })) has.push('attendance');
  if (challanIds.length) {
    const ids = { ids: challanIds, t: r.to_id };
    if (await count('SELECT COUNT(*) n FROM fee_payments WHERE challan_id IN (:ids)', ids)) has.push('a fee payment');
    if (await count('SELECT COUNT(*) n FROM fee_challans WHERE carried_to_challan_id IN (:ids) AND enrollment_id <> :t', ids)
      || await count('SELECT COUNT(*) n FROM fee_opening_balances WHERE carried_challan_id IN (:ids)', ids)
      || await count('SELECT COUNT(*) n FROM student_fee_items WHERE charged_challan_id IN (:ids) AND enrollment_id <> :t', ids)) has.push('dues of another enrollment on a challan');
  }
  return has.length ? `has ${has.join(', ')} in the next session` : null;
};

const main = async () => {
  console.log(APPLY ? 'APPLYING changes...\n' : 'DRY RUN: showing what would happen. Nothing is saved.\n');
  const rows = await rowsOf(`
    SELECT p.id, p.student_id, st.full_name, st.gr_no, c.name AS campus, cg.name AS class_name, cg.level,
           f.id AS from_id, f.status AS from_status, sf.name AS from_session,
           t.id AS to_id, t.campus_id AS to_campus, t.session_id AS to_session, ts.name AS to_session_name,
           t.created_at < p.created_at - INTERVAL 5 SECOND AS by_hand,
           EXISTS (SELECT 1 FROM exam_papers ep WHERE ep.exam_id = p.exam_id AND ep.class_group_id = f.class_group_id) AS in_exam
      FROM promotions p
      JOIN enrollments f ON f.id = p.from_enrollment_id
      JOIN class_groups cg ON cg.id = f.class_group_id
      JOIN campuses c ON c.id = f.campus_id
      JOIN academic_sessions sf ON sf.id = f.session_id
      JOIN students st ON st.id = p.student_id
      LEFT JOIN enrollments t ON t.id = p.to_enrollment_id
      LEFT JOIN academic_sessions ts ON ts.id = t.session_id
     WHERE p.outcome = 'stayed' AND p.to_enrollment_id IS NOT NULL
       AND (p.percent IS NULL OR NOT EXISTS (SELECT 1 FROM exam_papers ep WHERE ep.exam_id = p.exam_id AND ep.class_group_id = f.class_group_id))
     ORDER BY c.name, cg.level, f.class_no`);
  // rows that only note "stayed" for the same two groups (nothing to move, the note goes)
  const notes = await rowsOf(`
    SELECT p.id FROM promotions p JOIN enrollments f ON f.id = p.from_enrollment_id
     WHERE p.outcome = 'stayed' AND p.to_enrollment_id IS NULL
       AND (p.percent IS NULL OR NOT EXISTS (SELECT 1 FROM exam_papers ep WHERE ep.exam_id = p.exam_id AND ep.class_group_id = f.class_group_id))`);
  if (!rows.length && !notes.length) {
    console.log('Nothing to do: nobody without a result, and no class outside the exam, was put into the next session.');
    await sequelize.close();
    return;
  }

  const plan = [];
  const left = [];
  const table = new Map();
  const noChallan = new Map(); // months billed only on the removed challans
  for (const r of rows) {
    const challans = r.to_id ? await rowsOf('SELECT id, month, year, status FROM fee_challans WHERE enrollment_id = :t', { t: r.to_id }) : [];
    const ids = challans.map((x) => x.id);
    const why = await whyNot(r, ids);
    const key = `${r.campus} ${r.class_name}`;
    if (!table.has(key)) table.set(key, { campus: r.campus, class: r.class_name, 'in the exam': r.in_exam ? 'yes' : 'NO', 'back to the old session': 0, 'unpaid challans removed': 0, 'left alone': 0 });
    const line = table.get(key);
    if (why) { left.push(`${r.full_name} (${r.gr_no ?? 'no GR No'}, ${key}): ${why}`); line['left alone'] += 1; continue; }
    plan.push({ ...r, ids });
    line['back to the old session'] += 1;
    line['unpaid challans removed'] += ids.length;
    for (const ch of challans.filter((x) => x.status !== 'cancelled')) {
      const old = await count("SELECT COUNT(*) n FROM fee_challans WHERE enrollment_id = :f AND month = :m AND year = :y AND status <> 'cancelled'",
        { f: r.from_id, m: ch.month, y: ch.year });
      if (!old) { const k = `${key}, month ${ch.month}/${ch.year}, session ${r.from_session}`; noChallan.set(k, (noChallan.get(k) ?? 0) + 1); }
    }
  }
  console.table([...table.values()]);
  console.log(`${plan.length} student(s) go back to their old session; ${left.length} left alone; ${notes.length} note(s) "stayed" removed.`);
  for (const l of left) console.log(`  - left alone: ${l}`);
  if (noChallan.size) {
    console.log('\nThese had a challan only in the next session: generate it again in the old session afterwards (Fees -> Challans):');
    for (const [k, n] of noChallan) console.log(`  - ${k}: ${n} student(s)`);
  }
  if ((!plan.length && !notes.length) || !APPLY) {
    if (!APPLY) console.log('\nDry run only. Run again with --apply to back up and make these changes.');
    await sequelize.close();
    return;
  }

  const { file, size } = backup('step73');
  console.log(`\nBackup written: ${file} (${size} bytes)\n`);
  await sequelize.transaction(async (transaction) => {
    const run = (sql, replacements) => sequelize.query(sql, { replacements, transaction });
    if (notes.length) await run('DELETE FROM promotions WHERE id IN (:ids)', { ids: notes.map((n) => n.id) });
    for (const r of plan) {
      await run('DELETE FROM promotions WHERE id = :id', { id: r.id });
      if (r.ids.length) {
        await run('UPDATE fee_challans SET carried_to_challan_id = NULL WHERE id IN (:ids)', { ids: r.ids });
        await run('DELETE FROM fee_challan_items WHERE challan_id IN (:ids)', { ids: r.ids });
        await run('UPDATE student_fee_items SET charged_challan_id = NULL WHERE charged_challan_id IN (:ids)', { ids: r.ids });
        await run('DELETE FROM fee_challans WHERE id IN (:ids)', { ids: r.ids });
      }
      await run('DELETE FROM student_fee_items WHERE enrollment_id = :t', { t: r.to_id });
      await run('DELETE FROM enrollments WHERE id = :t', { t: r.to_id });
      await run("UPDATE enrollments SET status = 'active', left_on = NULL, status_reason = NULL, status_changed_at = NOW(), updated_at = NOW() WHERE id = :f", { f: r.from_id });
    }
  });
  console.log(`done: ${plan.length} student(s) are active in their old session again, ${notes.length} note(s) removed`);
  console.log('\nFinished. Start the backend now.');
  await sequelize.close();
};

main().catch(async (err) => {
  console.error(`\nStopped: ${err.message}\nNothing was changed (everything is done together or not at all).`);
  await sequelize.close().catch(() => {});
  process.exit(1);
});
