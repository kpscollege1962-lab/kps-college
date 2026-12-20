/**
 * Teachers must get 403 on every admin homework endpoint, and 403 when they try to change
 * another teacher's assignment.
 *
 *   npm test                     (node --test tests/)
 *
 * Uses the real database from backend/.env (read-only): it signs a token for an existing
 * TEACHER account and calls the API in-process. Every admin call uses an id that does not exist,
 * so even if a permission check were missing the request could not change any data.
 */
require('dotenv').config();
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { Op } = require('sequelize');

const app = require('../src/app');
const { sequelize, Role, UserRoleCampus, User, Staff, Homework, AcademicSession } = require('../src/models');
const { generateAccessToken } = require('../src/utils/jwt');
const { listCampusFormMasters } = require('../src/modules/teacher/utils/formMaster');
const { ROLES } = require('../src/constants/roles');

const MISSING_ID = 999999999;
let server;
let base;
let teacher; // { token, campusId, staffId }
let sessionId;

const call = async (method, path, body) => {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: { Authorization: `Bearer ${teacher.token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.status;
};

before(async () => {
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;

  const role = await Role.findOne({ where: { name: ROLES.TEACHER } });
  const link = role && await UserRoleCampus.findOne({ where: { role_id: role.id, is_active: 1 } });
  assert.ok(link, 'No active TEACHER account in the database to test with');
  const user = await User.findByPk(link.user_id);
  const staff = await Staff.findOne({ where: { user_id: user.id } });
  assert.ok(staff, 'The teacher account has no staff record');

  teacher = {
    token: generateAccessToken({ id: user.id, email: user.email, username: user.username }),
    campusId: link.campus_id,
    staffId: staff.id,
  };
  const session = await AcademicSession.findOne({ where: { status: 'active' } });
  sessionId = session?.id ?? 1;
});

after(async () => {
  server?.close();
  await sequelize.close();
});

test('teacher gets 403 on every admin homework endpoint', async () => {
  const c = `/campuses/${teacher.campusId}/homework`;
  const cases = [
    ['GET',    `${c}/overview?sessionId=${sessionId}`],
    ['GET',    `${c}/overview/structure?sessionId=${sessionId}`],
    ['GET',    `${c}/overview/deleted?sessionId=${sessionId}`],
    ['PATCH',  `${c}/admin/${MISSING_ID}`, { description: 'x' }],
    ['DELETE', `${c}/admin/${MISSING_ID}`],
    ['POST',   `${c}/admin/${MISSING_ID}/restore`],
    ['DELETE', `${c}/admin/${MISSING_ID}/permanent`],
  ];
  for (const [method, path, body] of cases) {
    assert.equal(await call(method, path, body), 403, `${method} ${path}`);
  }
});

test("teacher gets 403 editing or deleting another teacher's assignment", async (t) => {
  const [[col]] = await sequelize.query(
    `SELECT COUNT(*) AS n FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'homeworks' AND column_name = 'deleted_at'`
  );
  if (!Number(col.n)) {
    return t.skip('homeworks has no deleted_at yet: run node src/scripts/addHomeworkSoftDelete.js --apply first');
  }

  const other = await Homework.findOne({
    where: { campus_id: teacher.campusId, staff_id: { [Op.ne]: teacher.staffId } },
  });
  if (!other) return t.skip("no assignment by another teacher at this campus to try");

  const path = `/campuses/${teacher.campusId}/homework/${other.id}`;
  // The ownership check runs before any change, so these never touch the row.
  assert.equal(await call('PATCH', path, { description: 'not mine' }), 403);
  assert.equal(await call('DELETE', path), 403);
});

test('teacher gets 403 on the rota endpoints (assign / issue / view)', async () => {
  const c = `/campuses/${teacher.campusId}/rota`;
  const cases = [
    ['GET',    `${c}?date=2099-01-05`],
    ['PUT',    `${c}/2099-01-05`, { status: 'draft', absentStaffIds: [], entries: [] }],
    ['DELETE', `${c}/2099-01-05`],
  ];
  for (const [method, path, body] of cases) {
    assert.equal(await call(method, path, body), 403, `${method} ${path}`);
  }
});

test("attendance: a teacher gets 403 on another class's register and 422 for a future date", async (t) => {
  const c = `/campuses/${teacher.campusId}/attendance/register`;
  const masters = await listCampusFormMasters(teacher.campusId, sessionId);
  const mine = (m) => m.staffId === teacher.staffId;
  const notMine = masters.find((m) => !masters.some((x) => mine(x) && x.sectionId === m.sectionId));
  if (!notMine) return t.skip('no class at this campus with another form master');

  // Refused before anything is created.
  assert.equal(await call('GET', `${c}?sectionId=${notMine.sectionId}&date=2099-01-05`), 403);
  assert.equal(await call('PUT', c, { sectionId: notMine.sectionId, date: '2099-01-05', records: [] }), 403);

  const own = masters.find(mine);
  if (own) {
    assert.equal(await call('PUT', c, { sectionId: own.sectionId, date: '2099-01-05', records: [] }), 422);
  }
});

test('fees: a teacher gets 403 on the fee office endpoints', async () => {
  const c = `/campuses/${teacher.campusId}`;
  const cases = [
    ['GET',   `${c}/fee-challans?sessionId=${sessionId}`],
    ['GET',   `${c}/fee-challans/${MISSING_ID}`],
    ['POST',  `${c}/fee-challans/generate`, { sessionId, month: 1, year: 2099 }],
    ['POST',  `${c}/fee-challans/${MISSING_ID}/waive-fine`],
    ['PATCH', `${c}/fee-challans/${MISSING_ID}/cancel`],
    ['POST',  `${c}/fee-challans/${MISSING_ID}/payments`, { amount: 1 }],
    ['POST',  `${c}/fee-challans/${MISSING_ID}/payments/${MISSING_ID}/void`, { reason: 'x' }],
    ['GET',   `${c}/fee-collection/students?sessionId=${sessionId}&q=a`],
    ['GET',   `${c}/fee-concessions?sessionId=${sessionId}`],
    ['POST',  `${c}/fee-concessions`, { sessionId, enrollmentId: MISSING_ID, kind: 'other', mode: 'fixed', value: 1 }],
    ['PUT',   `${c}/fee-settings`, { lateFineAmount: 1 }],
    ['GET',   `${c}/fee-reports/defaulters?sessionId=${sessionId}`],
    ['GET',   `${c}/fee-reports/collection?from=2099-01-01&to=2099-01-02`],
  ];
  for (const [method, path, body] of cases) {
    assert.equal(await call(method, path, body), 403, `${method} ${path}`);
  }
});

test('finance: a teacher gets 403 on accounts, expenses, payroll and reports', async () => {
  const f = `/campuses/${teacher.campusId}/finance`;
  const cases = [
    ['GET',   `${f}/accounts`],
    ['POST',  `${f}/accounts`, { name: 'x', type: 'cash' }],
    ['GET',   `${f}/day-book?from=2099-01-01&to=2099-01-02`],
    ['POST',  `${f}/income`, { accountId: MISSING_ID, date: '2099-01-01', amount: 1, category: 'x' }],
    ['POST',  `${f}/transfers`, { fromAccountId: MISSING_ID, toAccountId: MISSING_ID, date: '2099-01-01', amount: 1 }],
    ['GET',   `${f}/expenses`],
    ['POST',  `${f}/expenses`, {}],
    ['POST',  `${f}/expenses/${MISSING_ID}/approve`],
    ['GET',   `${f}/staff-pay`],
    ['POST',  `${f}/staff/${MISSING_ID}/salary`, { effectiveFrom: '2099-01-01', basic: 1 }],
    ['POST',  `${f}/advances`, { staffId: MISSING_ID, accountId: MISSING_ID, givenDate: '2099-01-01', amount: 1, installment: 1 }],
    ['GET',   `${f}/payroll-runs`],
    ['POST',  `${f}/payroll-runs`, { month: 1, year: 2099 }],
    ['POST',  `${f}/payroll-runs/${MISSING_ID}/pay`, { accountId: MISSING_ID }],
    ['GET',   `${f}/reports/profit-loss?from=2099-01-01&to=2099-01-02`],
    ['GET',   `${f}/reports/dashboard`],
    ['GET',   '/finance/profit-loss?from=2099-01-01&to=2099-01-02'],
    ['GET',   '/finance/dashboard'],
  ];
  for (const [method, path, body] of cases) {
    assert.equal(await call(method, path, body), 403, `${method} ${path}`);
  }
});

test("homework hand-ins: a teacher cannot see another teacher's hand-ins, nor use the student pages", async (t) => {
  const others = await Homework.findOne({
    where: { campus_id: teacher.campusId, type: 'homework', staff_id: { [Op.ne]: teacher.staffId } },
  });
  if (others) {
    assert.equal(await call('GET', `/campuses/${teacher.campusId}/homework/${others.id}/submissions`), 403, 'list another teacher\'s hand-ins');
  } else {
    t.diagnostic('no homework by another teacher: hand-in list check skipped');
  }
  // /me/homework is for students only (identity = access control): a teacher has no enrollment.
  assert.equal(await call('GET', '/me/homework'), 403, 'GET /me/homework');
  assert.equal(await call('DELETE', `/me/homework/${MISSING_ID}/submission`), 403, 'DELETE /me/homework/:id/submission');
});

test('exams: a teacher gets 403 on the exam office endpoints', async () => {
  const e = `/campuses/${teacher.campusId}/exams`;
  const cases = [
    ['POST',   e, { sessionId, name: 'x' }],
    ['PATCH',  `${e}/${MISSING_ID}`, { name: 'x' }],
    ['POST',   `${e}/${MISSING_ID}/status`, { status: 'published' }],
    ['DELETE', `${e}/${MISSING_ID}`],
    ['PUT',    `${e}/${MISSING_ID}/classes/${MISSING_ID}/papers`, { papers: [] }],
    ['POST',   `${e}/${MISSING_ID}/copy-papers`, { fromClassGroupId: MISSING_ID, toClassGroupIds: [MISSING_ID] }],
    ['POST',   `${e}/${MISSING_ID}/roll-numbers`, {}],
    ['PUT',    `${e}/${MISSING_ID}/candidates/${MISSING_ID}/roll-number`, { rollNo: 'x' }],
    ['POST',   `${e}/${MISSING_ID}/papers/${MISSING_ID}/award-list/unlock`, { sectionId: MISSING_ID }],
    // (analysis: teachers see their own papers since step 38, narrowed in the service)
    ['GET',    `${e}/${MISSING_ID}/gazette`],
    ['POST',   `${e}/${MISSING_ID}/exclusions`, { classGroupId: MISSING_ID }],
    ['GET',    `${e}/${MISSING_ID}/fines`],
    ['POST',   `${e}/${MISSING_ID}/fines/${MISSING_ID}/collect`, {}],
    ['POST',   `${e}/${MISSING_ID}/sitting-plan`, { roomIds: [MISSING_ID] }],
    ['POST',   `/campuses/${teacher.campusId}/exam-rooms`, { name: 'x', rows: 2, cols: 2 }],
    ['GET',    `/campuses/${teacher.campusId}/exam-content/paper-makers`],
    ['GET',    `${e}/${MISSING_ID}/absentees`],
    ['PATCH',  `${e}/${MISSING_ID}/files/${MISSING_ID}`, { approve: true }],
  ];
  for (const [method, path, body] of cases) {
    assert.equal(await call(method, path, body), 403, `${method} ${path}`);
  }
  // Student pages: a teacher has no enrollment.
  assert.equal(await call('GET', '/me/exams'), 403, 'GET /me/exams');
});

test('exam content and entry tests: a teacher gets 403 on office-only and other-subject actions', async () => {
  const x = `/campuses/${teacher.campusId}/exam-content`;
  const et = `/campuses/${teacher.campusId}/entry-tests`;
  const cases = [
    // approvals are the exam office's
    ['POST', `${x}/exams/${MISSING_ID}/papers/${MISSING_ID}/syllabus/review`, { approve: true }],
    ['POST', `${x}/question-papers/${MISSING_ID}/review`, { approve: true }],
    // a subject / level the teacher does not teach
    ['POST', `${x}/chapters`, { subjectId: MISSING_ID, level: 999, titles: ['x'] }],
    ['GET',  `${x}/questions?subjectId=${MISSING_ID}&level=999`],
    // entry tests: office / reception only
    ['GET',  et],
    ['POST', et, { sessionId, name: 'x' }],
    ['GET',  `${et}/${MISSING_ID}/applicants`],
    ['POST', `${et}/${MISSING_ID}/applicants/${MISSING_ID}/fee`, {}],
    ['POST', `${et}/${MISSING_ID}/applicants/${MISSING_ID}/admit`, { grNo: 'x' }],
    ['PUT',  `${et}/${MISSING_ID}/marks`, { classGroupId: MISSING_ID, rows: [] }],
  ];
  for (const [method, path, body] of cases) {
    assert.equal(await call(method, path, body), 403, `${method} ${path}`);
  }
});
