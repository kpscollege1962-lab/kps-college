const { QueryTypes } = require('sequelize');
const { sequelize } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { removeFile } = require('../../../utils/localFiles');
const { noteActivity } = require('../../../utils/activityLog');

// ── Delete a student / staff member COMPLETELY (27 Dec 2026, client; Super Admin only) ──────────
// Everything about the person goes: profile, enrollments, marks, attendance, homework, requests,
// cards, photos and files, the login account. Refused when the person has MONEY in the cash book
// (a fee payment, a collected exam / library fine, a paid / approved payslip, a staff advance), so
// the cash book and Profit & loss stay right.
// The rows are found through the database's own foreign keys (information_schema), so tables added
// later are covered too: a key that would refuse the delete (RESTRICT / NO ACTION) is followed and
// its rows deleted first; CASCADE ones are followed as well (their own children); SET NULL ones are
// left to the database. Files (columns *public_id, exam_marks.extra_sheet_files) are removed after
// the transaction has committed. One transaction: all or nothing.

let fkCache = null;
const foreignKeys = async () => {
  if (fkCache) return fkCache;
  const rows = await sequelize.query(
    `SELECT k.TABLE_NAME AS t, k.COLUMN_NAME AS c, k.REFERENCED_TABLE_NAME AS rt, k.REFERENCED_COLUMN_NAME AS rc, r.DELETE_RULE AS d
     FROM information_schema.KEY_COLUMN_USAGE k
     JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
     WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL`,
    { type: QueryTypes.SELECT },
  );
  const cols = await sequelize.query(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()`,
    { type: QueryTypes.SELECT },
  );
  const columns = new Map();
  for (const x of cols) {
    if (!columns.has(x.t)) columns.set(x.t, new Set());
    columns.get(x.t).add(x.c);
  }
  fkCache = { rows, columns, at: Date.now() };
  setTimeout(() => { fkCache = null; }, 10 * 60 * 1000).unref?.();
  return fkCache;
};

const q = (sql, replacements, transaction) => sequelize.query(sql, { replacements, transaction, type: QueryTypes.SELECT });
const exec = (sql, replacements, transaction) => sequelize.query(sql, { replacements, transaction });
const ident = (s) => `\`${String(s).replace(/`/g, '')}\``;

// delete rows of `table` whose `column` is one of `values`, after everything that points at them
const purge = async (ctx, table, column, values, depth = 0) => {
  if (!values.length || depth > 12) return;
  const { rows: fks, columns } = ctx.schema;
  const cols = columns.get(table) ?? new Set();
  const hasId = cols.has('id');
  const ids = hasId
    ? (await q(`SELECT id FROM ${ident(table)} WHERE ${ident(column)} IN (?)`, [values], ctx.t)).map((r) => r.id)
    : [];
  if (hasId && !ids.length) return;
  if (hasId) {
    for (const fk of fks.filter((f) => f.rt === table && f.rc === 'id' && f.d !== 'SET NULL')) {
      if (fk.t === table) continue; // a row pointing at another row of the same table (carried challans): SET NULL / same delete
      await purge(ctx, fk.t, fk.c, ids, depth + 1);
    }
    // files kept by these rows
    const fileCols = [...cols].filter((c) => /public_id$/.test(c) || c === 'extra_sheet_files');
    if (fileCols.length) {
      const found = await q(`SELECT ${fileCols.map(ident).join(', ')} FROM ${ident(table)} WHERE id IN (?)`, [ids], ctx.t);
      for (const r of found) {
        for (const c of fileCols) {
          const v = r[c];
          if (!v) continue;
          if (c === 'extra_sheet_files') {
            try { for (const f of JSON.parse(v) ?? []) if (f?.public_id) ctx.files.push(f.public_id); } catch { /* not a list */ }
          } else ctx.files.push(v);
        }
      }
    }
    // rows of the same table pointing at these (e.g. a challan carried to another): emptied first
    for (const fk of fks.filter((f) => f.rt === table && f.t === table)) {
      await exec(`UPDATE ${ident(table)} SET ${ident(fk.c)} = NULL WHERE ${ident(fk.c)} IN (?)`, [ids], ctx.t);
    }
  }
  const [res] = await exec(`DELETE FROM ${ident(table)} WHERE ${ident(column)} IN (?)`, [values], ctx.t);
  const n = Number(res?.affectedRows ?? ids.length ?? 0);
  if (n) ctx.counts.set(table, (ctx.counts.get(table) ?? 0) + n);
};

// rows that would be deleted (dry run: counts per table, nothing changed)
const countTree = async (schema, table, column, values, counts, depth = 0, seen = new Set()) => {
  if (!values.length || depth > 12) return;
  const cols = schema.columns.get(table) ?? new Set();
  if (!cols.has('id')) {
    const [{ n }] = await q(`SELECT COUNT(*) AS n FROM ${ident(table)} WHERE ${ident(column)} IN (?)`, [values]);
    if (Number(n)) counts.set(table, (counts.get(table) ?? 0) + Number(n));
    return;
  }
  const ids = (await q(`SELECT id FROM ${ident(table)} WHERE ${ident(column)} IN (?)`, [values])).map((r) => r.id).filter((id) => !seen.has(`${table}:${id}`));
  if (!ids.length) return;
  for (const id of ids) seen.add(`${table}:${id}`);
  counts.set(table, (counts.get(table) ?? 0) + ids.length);
  for (const fk of schema.rows.filter((f) => f.rt === table && f.rc === 'id' && f.d !== 'SET NULL' && f.t !== table)) {
    await countTree(schema, fk.t, fk.c, ids, counts, depth + 1, seen);
  }
};

const LABELS = {
  students: 'Student profile', staff: 'Staff profile', enrollments: 'Enrollments', attendance_records: 'Attendance marks',
  exam_marks: 'Exam marks', exam_candidates: 'Roll numbers', exam_seats: 'Exam seats', exam_exclusions: 'Left out of exams',
  exam_fines: 'Exam fines', class_test_marks: 'Class test marks', dmc_codes: 'DMC check numbers', fee_challans: 'Fee challans',
  fee_challan_items: 'Fee challan lines', student_concessions: 'Fee concessions', student_fee_items: 'Own fee amounts',
  fee_opening_balances: 'Old dues', fee_clearances: 'Fee clearance', homework_submissions: 'Homework hand-ins', homeworks: 'Homework posted',
  student_requests: 'Requests', student_contacts: 'Contacts', student_register_entries: 'Register entries', guardian_students: 'Guardian links',
  library_loans: 'Library loans', card_issue_items: 'Cards & certificates', discipline_records: 'Disciplinary records',
  discipline_clearances: 'Discipline clearance', promotions: 'Promotion rows', staff_postings: 'Postings', staff_phones: 'Phones',
  staff_qualifications: 'Qualifications', staff_salary_structures: 'Salary structures', payslips: 'Payslips (not approved)',
  class_teacher_assignments: 'Class teacher assignments', rota_absences: 'Rota absences', rota_entries: 'Rota periods',
  exam_duties: 'Exam duties', exam_paper_makers: 'Paper making access', exam_paper_teachers: 'Marks appointments',
  users: 'Login account', user_role_campuses: 'Roles', user_global_roles: 'Admin roles', lecture_boards: 'Whiteboards',
  todo_items: 'To-do list', user_signatures: 'Signature', password_reset_tokens: 'Password reset links',
};
const label = (t) => LABELS[t] ?? t.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const isSuper = async (userId) => {
  const [r] = await q(
    `SELECT COUNT(*) AS n FROM user_global_roles g JOIN roles r ON r.id = g.role_id WHERE g.user_id = ? AND g.is_active = 1 AND r.name = 'SUPER_ADMIN'`,
    [userId],
  );
  return Number(r.n) > 0;
};
const assertSuper = async (userId) => {
  if (!(await isSuper(userId))) throw new ApiError(403, 'Only the Super Admin can delete a person completely');
};

const count = async (sql, params) => Number((await q(sql, params))[0]?.n ?? 0);
const money = (n) => `Rs ${Number(n ?? 0).toLocaleString('en-PK')}`;

// what stops it (money) and the login account
const studentFacts = async (studentId) => {
  const [st] = await q('SELECT id, full_name, gr_no, user_id FROM students WHERE id = ?', [studentId]);
  if (!st) throw new ApiError(404, 'Student not found');
  const enr = (await q('SELECT id FROM enrollments WHERE student_id = ?', [studentId])).map((r) => r.id);
  const blocked = [];
  if (enr.length) {
    const [p] = await q(
      `SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN p.voided_at IS NULL THEN p.amount ELSE 0 END), 0) AS total
       FROM fee_payments p JOIN fee_challans c ON c.id = p.challan_id WHERE c.enrollment_id IN (?)`, [enr],
    );
    if (Number(p.n)) blocked.push(`${p.n} fee payment(s) (${money(p.total)}) in the cash book`);
    const fines = await count(`SELECT COUNT(*) AS n FROM exam_fines WHERE enrollment_id IN (?) AND (status = 'paid' OR txn_id IS NOT NULL)`, [enr]).catch(() => 0);
    if (fines) blocked.push(`${fines} exam fine(s) collected`);
  }
  const lib = await count(`SELECT COUNT(*) AS n FROM library_loans WHERE student_id = ? AND fine_txn_id IS NOT NULL`, [studentId]).catch(() => 0);
  if (lib) blocked.push(`${lib} library fine(s) collected`);
  return { person: { id: st.id, name: st.full_name, code: st.gr_no ? `GR ${st.gr_no}` : null, userId: st.user_id }, blocked };
};

const staffFacts = async (staffId) => {
  const [sf] = await q('SELECT id, full_name, cnic, user_id FROM staff WHERE id = ?', [staffId]);
  if (!sf) throw new ApiError(404, 'Staff member not found');
  const blocked = [];
  const slips = await count(
    `SELECT COUNT(*) AS n FROM payslips s JOIN payroll_runs r ON r.id = s.payroll_run_id WHERE s.staff_id = ? AND r.status IN ('approved', 'paid')`, [staffId],
  ).catch(() => count('SELECT COUNT(*) AS n FROM payslips WHERE staff_id = ?', [staffId]));
  if (slips) blocked.push(`${slips} approved / paid payslip(s)`);
  const adv = await count('SELECT COUNT(*) AS n FROM staff_advances WHERE staff_id = ?', [staffId]).catch(() => 0);
  if (adv) blocked.push(`${adv} staff advance(s) in the cash book`);
  const lib = await count('SELECT COUNT(*) AS n FROM library_loans WHERE staff_id = ? AND fine_txn_id IS NOT NULL', [staffId]).catch(() => 0);
  if (lib) blocked.push(`${lib} library fine(s) collected`);
  return { person: { id: sf.id, name: sf.full_name, code: sf.cnic ? `CNIC ${sf.cnic}` : null, userId: sf.user_id }, blocked };
};

// the login account goes too, unless it is an admin account (Super Admin / School Admin) or the
// account of another person as well
const accountFate = async (kind, person) => {
  if (!person.userId) return { userId: null, keep: null };
  const admin = await count('SELECT COUNT(*) AS n FROM user_global_roles WHERE user_id = ? AND is_active = 1', [person.userId]);
  if (admin) return { userId: person.userId, keep: 'it is an admin account (Super Admin / School Admin): only its link is removed' };
  const other = kind === 'student'
    ? await count('SELECT COUNT(*) AS n FROM staff WHERE user_id = ?', [person.userId])
    : await count('SELECT COUNT(*) AS n FROM students WHERE user_id = ?', [person.userId]);
  if (other) return { userId: person.userId, keep: 'the same account belongs to another person: only its link is removed' };
  return { userId: person.userId, keep: null };
};

const facts = (kind, id) => (kind === 'student' ? studentFacts(id) : staffFacts(id));
const rootOf = (kind) => (kind === 'student' ? 'students' : 'staff');

// GET …/delete-check: what would go, and what stops it
const deleteCheck = async ({ kind, id, actorId }) => {
  await assertSuper(actorId);
  const { person, blocked } = await facts(kind, id);
  const schema = await foreignKeys();
  const counts = new Map();
  await countTree(schema, rootOf(kind), 'id', [id], counts);
  if (kind === 'student') {
    const promos = await count('SELECT COUNT(*) AS n FROM promotions WHERE student_id = ?', [id]).catch(() => 0);
    if (promos) counts.set('promotions', Math.max(counts.get('promotions') ?? 0, promos));
  }
  const account = await accountFate(kind, person);
  if (account.userId && !account.keep) await countTree(schema, 'users', 'id', [account.userId], counts);
  return {
    kind,
    person: { id: person.id, name: person.name, code: person.code },
    blocked,
    canDelete: !blocked.length,
    account: account.userId ? { kept: Boolean(account.keep), why: account.keep } : null,
    rows: [...counts.entries()].map(([table, n]) => ({ table, label: label(table), count: n })).sort((a, b) => b.count - a.count),
  };
};

// DELETE …/permanent {confirm: 'DELETE'}
const deletePerson = async ({ kind, id, actorId, confirm }) => {
  await assertSuper(actorId);
  if (String(confirm ?? '').trim().toUpperCase() !== 'DELETE') throw new ApiError(422, 'Type DELETE to confirm');
  const { person, blocked } = await facts(kind, id);
  if (blocked.length) throw new ApiError(409, `Cannot delete ${person.name}: ${blocked.join('; ')}. Money in the cash book is never deleted.`);
  const account = await accountFate(kind, person);
  const ctx = { schema: await foreignKeys(), counts: new Map(), files: [], t: null };
  await sequelize.transaction(async (t) => {
    ctx.t = t;
    if (kind === 'student') {
      // no foreign key on these columns: removed by hand
      await exec('DELETE FROM promotions WHERE student_id = ?', [id], t).catch(() => {});
    }
    await purge(ctx, rootOf(kind), 'id', [id]);
    if (account.userId && !account.keep) await purge(ctx, 'users', 'id', [account.userId]);
  });
  for (const f of ctx.files) removeFile(f);
  const rows = [...ctx.counts.entries()].map(([table, n]) => ({ table, label: label(table), count: n }));
  // these deletes are plain SQL (no model hooks): one line per table for the activity log
  noteActivity({ op: 'delete', model: kind === 'student' ? 'Student' : 'Staff', table: rootOf(kind), id, fields: { name: [person.name, null], ...(person.code ? { code: [person.code, null] } : {}) } });
  for (const r of rows) noteActivity({ op: 'bulk-delete', model: null, table: r.table, id: null, where: `of ${person.name}`, fields: { rows: [r.count, null] } });
  return { kind, person: { id: person.id, name: person.name, code: person.code }, rows, files: ctx.files.length, accountKept: Boolean(account.keep) };
};

module.exports = { deleteCheck, deletePerson };
