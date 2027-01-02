// The SAME class in two sessions ("9th EAGLE" of 2026 and of 2027). After a partial promotion both
// run together: the students held back in the old one and the promoted ones in the new one sit in
// the same room with the same teachers. So (user's rules, Jan 2027):
//   - the timetable of the old session's class is copied to the new session's class (copyTimetable);
//   - one teacher in both of them in the same period is ONE lesson, not a clash (teacherClash).
// Pairing rule (used by both, so they never disagree): same level, and the same name when a level has
// several classes; sections by name, else the only section of each.
const norm = (s) => String(s ?? '').trim().toLowerCase();
const posKey = (classGroupId, sectionId) => `${classGroupId}-${sectionId}`;

// One row per class + section: [{ key, classGroupId, sectionId, className, plainName, sectionName,
// level, sessionId, sessionName, place }] (place = "9th EAGLE").
const loadRows = async (classGroupIds, transaction) => {
  const ids = [...new Set(classGroupIds)];
  if (!ids.length) return [];
  const { ClassGroup, Section, AcademicSession } = require('../../../models');
  const groups = await ClassGroup.findAll({
    where: { id: ids },
    attributes: ['id', 'name', 'level', 'session_id'],
    include: [
      { model: Section, as: 'sections', attributes: ['id', 'name'] },
      { model: AcademicSession, as: 'session', attributes: ['id', 'name'] },
    ],
    transaction,
  });
  return groups
    .sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.id - b.id)
    .flatMap((g) => (g.sections ?? []).map((s) => ({
      key: posKey(g.id, s.id),
      classGroupId: g.id, sectionId: s.id,
      className: g.name, plainName: g.getDataValue('name'), sectionName: s.name ?? null,
      level: g.level, sessionId: g.session_id, sessionName: g.session?.name ?? null,
      place: `${g.name}${s.name ? ` ${s.name}` : ''}`,
    })));
};

// The rows of one session matched to the rows of another: Map(key in `from` -> row of `to`).
const pairRows = (from, to) => {
  const classes = (rows) => [...new Map(rows.map((r) => [r.classGroupId, r])).values()];
  const fromClasses = classes(from);
  const toClasses = classes(to);
  const out = new Map();
  for (const f of fromClasses) {
    const level = (c) => (f.level == null ? norm(c.plainName) === norm(f.plainName) : c.level === f.level);
    const there = toClasses.filter(level);
    const match = there.find((c) => norm(c.plainName) === norm(f.plainName))
      ?? (there.length === 1 && fromClasses.filter(level).length === 1 ? there[0] : null);
    if (!match) continue;
    const mine = from.filter((r) => r.classGroupId === f.classGroupId);
    const theirs = to.filter((r) => r.classGroupId === match.classGroupId);
    for (const r of mine) {
      const hit = theirs.find((x) => norm(x.sectionName) === norm(r.sectionName))
        ?? (mine.length === 1 && theirs.length === 1 ? theirs[0] : null);
      if (hit) out.set(r.key, hit);
    }
  }
  return out;
};

// Which of these rows are the same class of another session: Map(key -> Set(keys)).
const twinMap = (rows) => {
  const bySession = new Map();
  for (const r of rows) {
    if (!bySession.has(r.sessionId)) bySession.set(r.sessionId, []);
    bySession.get(r.sessionId).push(r);
  }
  const sessions = [...bySession.values()];
  const out = new Map();
  const add = (a, b) => { if (!out.has(a)) out.set(a, new Set()); out.get(a).add(b); };
  for (let i = 0; i < sessions.length; i += 1) {
    for (let j = i + 1; j < sessions.length; j += 1) {
      for (const [key, row] of pairRows(sessions[i], sessions[j])) { add(key, row.key); add(row.key, key); }
    }
  }
  return out;
};

module.exports = { posKey, loadRows, pairRows, twinMap };
