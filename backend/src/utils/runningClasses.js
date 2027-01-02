// Which classes (class_groups rows) are really RUNNING at a campus, now that two sessions may be
// active together (a partial promotion: 9th held back in 2026 while the promoted 8th sit in
// 2027's 9th). Each class belongs to ONE session, so its id says the session.
//
//   - a class of a finished session (completed) never runs;
//   - the NEWEST open session's classes always count (its timetable may still be being built);
//   - a class of an OLDER open session counts only while it still has active students (a class
//     held back at promotion). An emptied class (everyone promoted) no longer blocks its
//     teachers and no longer shows in their timetable.
//
// `started` = the session has begun (active / closing): teachers teach these classes now.
// An UPCOMING session's classes only clash with classes of the same session (the two terms do
// not run at the same hour); started sessions clash with each other (same hour of the same day).

const OPEN = ['upcoming', 'active', 'closing'];
const STARTED = ['active', 'closing'];

// -> Map(classGroupId -> { classGroupId, sessionId, sessionName, started })
const runningClasses = async (campusId, { transaction } = {}) => {
  const { AcademicSession, ClassGroup, Enrollment } = require('../models');
  const sessions = await AcademicSession.findAll({
    where: { status: OPEN },
    attributes: ['id', 'name', 'status', 'start_date'],
    order: [['start_date', 'ASC'], ['id', 'ASC']],
    transaction,
  });
  const out = new Map();
  if (!sessions.length) return out;
  const groups = await ClassGroup.findAll({
    where: { ...(campusId ? { campus_id: campusId } : {}), session_id: sessions.map((s) => s.id) },
    attributes: ['id', 'session_id', 'campus_id'],
    transaction,
  });
  if (!groups.length) return out;

  // The newest open session OF THE CAMPUS (one that has classes there).
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const order = new Map(sessions.map((s, i) => [s.id, i]));
  const newestOf = new Map(); // campusId -> sessionId
  for (const g of groups) {
    const cur = newestOf.get(g.campus_id);
    if (cur == null || order.get(g.session_id) > order.get(cur)) newestOf.set(g.campus_id, g.session_id);
  }
  const older = groups.filter((g) => g.session_id !== newestOf.get(g.campus_id)).map((g) => g.id);
  const withStudents = new Set(older.length
    ? (await Enrollment.findAll({
      where: { class_group_id: older, status: 'active' },
      attributes: ['class_group_id'], group: ['class_group_id'], raw: true, transaction,
    })).map((r) => r.class_group_id)
    : []);

  for (const g of groups) {
    if (g.session_id !== newestOf.get(g.campus_id) && !withStudents.has(g.id)) continue;
    const s = byId.get(g.session_id);
    out.set(g.id, { classGroupId: g.id, sessionId: s.id, sessionName: s.name, started: STARTED.includes(s.status) });
  }
  return out;
};

// The classes teachers teach NOW (running, session started). Map like runningClasses. While two
// sessions run together a class without students is left out (2027's 10th while the 9th is still held
// back in 2026): the promotion gives the new session its whole timetable, and a teacher would see
// each class twice. With one session every class counts, also before its students come.
const teachingClasses = async (campusId, options = {}) => {
  const all = await runningClasses(campusId, options);
  const started = new Map([...all].filter(([, c]) => c.started));
  if (sessionsIn(started) < 2) return started;
  const { Enrollment } = require('../models');
  const rows = await Enrollment.findAll({
    where: { class_group_id: [...started.keys()], status: 'active' },
    attributes: ['class_group_id'], group: ['class_group_id'], raw: true, transaction: options.transaction,
  });
  const withStudents = new Set(rows.map((r) => r.class_group_id));
  return new Map([...started].filter(([id]) => withStudents.has(id)));
};

// The classes whose lessons happen at the same hour as `classGroupId`'s (for the teacher clash
// check): a started session's class = every running class of the started sessions; an upcoming
// session's class = the running classes of that same session. Always includes the class itself.
const clashScope = async (campusId, classGroupId, { transaction } = {}) => {
  const all = await runningClasses(campusId, { transaction });
  let me = all.get(classGroupId);
  if (!me) {
    const { ClassGroup, AcademicSession } = require('../models');
    const g = await ClassGroup.findByPk(classGroupId, {
      attributes: ['id', 'session_id'],
      include: [{ model: AcademicSession, as: 'session', attributes: ['id', 'status'] }],
      transaction,
    });
    me = { sessionId: g?.session_id ?? null, started: STARTED.includes(g?.session?.status) };
  }
  const ids = [...all.values()]
    .filter((c) => (me.started ? c.started : c.sessionId === me.sessionId))
    .map((c) => c.classGroupId);
  return new Set([...ids, classGroupId]);
};

// Two or more sessions' classes in one list -> callers label classes "9th · 2026".
const sessionsIn = (classes) => new Set([...classes.values()].map((c) => c.sessionId)).size;

module.exports = { runningClasses, teachingClasses, clashScope, sessionsIn, OPEN_SESSIONS: OPEN, STARTED_SESSIONS: STARTED };
