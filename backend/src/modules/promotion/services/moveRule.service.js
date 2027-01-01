// Students who move to another campus at promotion (step 72; client, Jan 2027: the Female Campus
// runs Nursery to 10th, the Male Campus starts at 3rd, so the Female Campus's boys go to the Male
// Campus when they reach its lowest class).
// campuses.promotion_move = JSON {toCampusId, who: boys | girls | all, level: null | class level}
// (level null = automatic: the lowest class of the other campus). Read with plain SQL (not on the
// Campus model, so older migration steps keep working); before step 72 = no rule.
const { sequelize, Campus, ClassGroup } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

const WHO = { boys: 'Boys', girls: 'Girls', all: 'Every student' };
const GENDER = { boys: 'male', girls: 'female' };

const cleanRule = (raw) => {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  if (!v || typeof v !== 'object' || !Number(v.toCampusId)) return null;
  const level = v.level === null || v.level === undefined || v.level === '' ? null : Number(v.level);
  return {
    toCampusId: Number(v.toCampusId),
    who: WHO[v.who] ? v.who : 'boys',
    level: Number.isInteger(level) ? level : null,
  };
};

// null = no rule (or step 72 not run yet: `ready` false)
const readRule = async (campusId) => {
  try {
    const [rows] = await sequelize.query('SELECT promotion_move FROM campuses WHERE id = ?', { replacements: [campusId] });
    return { ready: true, rule: cleanRule(rows[0]?.promotion_move ?? null) };
  } catch (e) {
    if (/unknown column/i.test(e.message)) return { ready: false, rule: null };
    throw e;
  }
};

const levelsOf = async (campusId, sessionIds) => {
  for (const sid of sessionIds.filter(Boolean)) {
    const rows = await ClassGroup.findAll({ where: { campus_id: campusId, session_id: sid }, attributes: ['id', 'name', 'level'], order: [['level', 'ASC']] });
    if (rows.length) return rows.map((c) => ({ level: c.level, name: c.name }));
  }
  return [];
};

// What the Promotion page shows and the plan uses. session / next = the sessions promoted from / into.
const ruleView = async (campusId, session, next) => {
  const { ready, rule } = await readRule(campusId);
  const others = await Campus.findAll({ where: { is_active: true }, attributes: ['id', 'name'], order: [['id', 'ASC']] });
  // every other campus with its classes (the dialog's "from class" list)
  const campuses = await Promise.all(others.filter((c) => c.id !== Number(campusId))
    .map(async (c) => ({ id: c.id, name: c.name, levels: await levelsOf(c.id, [next?.id, session?.id]) })));
  const view = { ready, set: false, campuses, who: 'boys', whoLabel: WHO.boys, level: null, auto: true, toCampus: null, moveLevel: null, moveClassName: null, levels: [] };
  if (!rule) return view;
  const to = campuses.find((c) => c.id === rule.toCampusId);
  if (!to) return view;
  // the other campus's classes: of the next session, else of this one
  const { levels } = to;
  const auto = rule.level === null;
  const moveLevel = auto ? (levels[0]?.level ?? null) : rule.level;
  return {
    ...view,
    set: true,
    toCampus: { id: to.id, name: to.name },
    who: rule.who,
    whoLabel: WHO[rule.who],
    level: rule.level,
    auto,
    moveLevel,
    moveClassName: levels.find((l) => l.level === moveLevel)?.name ?? null,
    levels,
  };
};

// does this student go with the rule
const movesWith = (view, student) => Boolean(view?.set && view.moveLevel !== null
  && (view.who === 'all' || (student?.gender && student.gender === GENDER[view.who])));

const saveRule = async (campusId, { toCampusId, who, level }) => {
  const { ready } = await readRule(campusId);
  if (!ready) throw new ApiError(409, 'Run database step 72 first (npm run db:migrate:apply)');
  if (!toCampusId) {
    await sequelize.query('UPDATE campuses SET promotion_move = NULL WHERE id = ?', { replacements: [campusId] });
    return null;
  }
  if (Number(toCampusId) === Number(campusId)) throw new ApiError(422, 'Choose another campus');
  const to = await Campus.findOne({ where: { id: toCampusId, is_active: true }, attributes: ['id'] });
  if (!to) throw new ApiError(404, 'Campus not found');
  if (!WHO[who]) throw new ApiError(422, 'Choose who moves: boys, girls or every student');
  const rule = { toCampusId: to.id, who, level: level === null || level === undefined ? null : Number(level) };
  await sequelize.query('UPDATE campuses SET promotion_move = ? WHERE id = ?', { replacements: [JSON.stringify(rule), campusId] });
  return rule;
};

module.exports = { ruleView, movesWith, saveRule, readRule, WHO };
