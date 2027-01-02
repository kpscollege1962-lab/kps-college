const { AsyncLocalStorage } = require('async_hooks');

// ── Activity log (27 Dec 2026, client: supervise every role's and user's activities) ──────────────
// `activityMiddleware` opens a store per request; Sequelize hooks (installed once on the connection,
// so EVERY model, now and in future) put each create / update / delete of that request in it with
// the old and new values; when the answer has gone out, one `activity_logs` row is written for
// every request that changes something (POST / PUT / PATCH / DELETE) and for every sign-in (also a
// failed one). Reading pages (GET) is not recorded. Passwords / tokens are never stored ('•••').
// Nothing here may break a request: every error is swallowed (before step 63 there is no table).

const als = new AsyncLocalStorage();

const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
// whiteboard autosave (every few seconds) and token refresh are not activities
const SKIP = [
  /^\/api\/v1\/campuses\/\d+\/lecture\/boards\/\d+\/pages\/\d+$/,
  /^\/api\/v1\/auth\/refresh/,
];
const LOGIN = /^\/api\/v1\/auth\/login\/?$/;
const SECRET = /password|token|secret|hash|otp/i;
const SKIP_FIELDS = new Set(['updatedAt', 'updated_at', 'createdAt', 'created_at']);
const SKIP_MODELS = new Set(['ActivityLog', 'Message']); // messages keep their own history
const MAX_CHANGES = 300;
const MAX_TEXT = 300;

const short = (v) => {
  if (v === undefined) return null;
  if (v === null) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (Buffer.isBuffer(v)) return '[file]';
  if (typeof v === 'object') {
    let s;
    try { s = JSON.stringify(v); } catch { s = '[data]'; }
    return s.length > MAX_TEXT ? `${s.slice(0, MAX_TEXT)}…` : s;
  }
  if (typeof v === 'string') return v.length > MAX_TEXT ? `${v.slice(0, MAX_TEXT)}…` : v;
  return v;
};
const val = (key, v) => (SECRET.test(key) ? (v == null ? null : '•••') : short(v));

const tableOf = (model) => {
  const t = model?.getTableName?.();
  return typeof t === 'string' ? t : t?.tableName ?? model?.name ?? null;
};
const idOf = (inst) => {
  const pk = inst?.constructor?.primaryKeyAttribute ?? 'id';
  return inst?.get?.(pk, { raw: true }) ?? inst?.dataValues?.[pk] ?? null;
};
// plain stored values (no Mr. / Miss, no superscript): what is really in the database
const rawOf = (inst, key) => (inst.dataValues ? inst.dataValues[key] : undefined);

const push = (entry) => {
  const st = als.getStore();
  if (!st || SKIP_MODELS.has(entry.model)) return;
  st.count += 1;
  if (st.changes.length < MAX_CHANGES) st.changes.push(entry);
};

const fieldsAll = (inst, before) => {
  const out = {};
  for (const key of Object.keys(inst.dataValues ?? {})) {
    if (SKIP_FIELDS.has(key)) continue;
    const v = rawOf(inst, key);
    if (v === null || v === undefined) continue;
    // included records (associations) are not this row's own values
    const isRecord = (x) => x && typeof x === 'object' && typeof x.get === 'function' && x.constructor?.primaryKeyAttribute;
    if (isRecord(v) || (Array.isArray(v) && v.some(isRecord))) continue;
    out[key] = before ? [val(key, v), null] : [null, val(key, v)];
  }
  return out;
};

// the where of a bulk update / delete, readable (Op symbols are left out by JSON)
const whereText = (where) => {
  if (!where) return null;
  try { return short(where); } catch { return null; }
};

const installActivityHooks = (sequelize) => {
  if (sequelize.__activityHooks) return;
  sequelize.__activityHooks = true;
  sequelize.addHook('afterCreate', (inst) => {
    if (!als.getStore()) return;
    push({ op: 'create', model: inst.constructor.name, table: tableOf(inst.constructor), id: idOf(inst), fields: fieldsAll(inst, false) });
  });
  sequelize.addHook('afterUpdate', (inst) => {
    if (!als.getStore()) return;
    const changed = (inst.changed() || []).filter((k) => !SKIP_FIELDS.has(k));
    if (!changed.length) return;
    const fields = {};
    for (const k of changed) {
      const before = inst._previousDataValues?.[k];
      const after = rawOf(inst, k);
      if (short(before) === short(after)) continue;
      fields[k] = [val(k, before), val(k, after)];
    }
    if (!Object.keys(fields).length) return;
    push({ op: 'update', model: inst.constructor.name, table: tableOf(inst.constructor), id: idOf(inst), fields });
  });
  sequelize.addHook('afterDestroy', (inst, options) => {
    if (!als.getStore()) return;
    const soft = Boolean(inst.constructor.options?.paranoid) && !options?.force;
    push({ op: soft ? 'soft-delete' : 'delete', model: inst.constructor.name, table: tableOf(inst.constructor), id: idOf(inst), fields: fieldsAll(inst, true) });
  });
  sequelize.addHook('beforeUpsert', (values, options) => {
    if (!als.getStore()) return;
    const fields = {};
    for (const [k, v] of Object.entries(values ?? {})) if (!SKIP_FIELDS.has(k) && v !== undefined) fields[k] = [null, val(k, v)];
    push({ op: 'upsert', model: options?.model?.name ?? null, table: tableOf(options?.model), id: values?.id ?? null, fields });
  });
  sequelize.addHook('afterBulkCreate', (instances, options) => {
    if (!als.getStore() || options?.individualHooks) return;
    for (const inst of instances ?? []) {
      push({ op: 'create', model: inst.constructor.name, table: tableOf(inst.constructor), id: idOf(inst), fields: fieldsAll(inst, false) });
    }
  });
  sequelize.addHook('afterBulkUpdate', (options) => {
    if (!als.getStore() || options?.individualHooks) return;
    const fields = {};
    for (const [k, v] of Object.entries(options?.attributes ?? {})) if (!SKIP_FIELDS.has(k)) fields[k] = [null, val(k, v)];
    if (!Object.keys(fields).length) return;
    push({ op: 'bulk-update', model: options.model?.name ?? null, table: tableOf(options.model), id: null, where: whereText(options.where), fields });
  });
  sequelize.addHook('afterBulkDestroy', (options) => {
    if (!als.getStore() || options?.individualHooks) return;
    const soft = Boolean(options.model?.options?.paranoid) && !options?.force;
    push({ op: soft ? 'bulk-soft-delete' : 'bulk-delete', model: options.model?.name ?? null, table: tableOf(options.model), id: null, where: whereText(options.where), fields: {} });
  });
};

// /api/v1/campuses/3/fee-challans/12/payments -> 'fee-challans'; /api/v1/me/photo -> 'me/photo'
const moduleOf = (path) => {
  const parts = path.replace(/^\/api\/v1\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'campuses' && /^\d+$/.test(parts[1] ?? '')) return parts[2] ?? 'campuses';
  if (parts[0] === 'me' && parts[1]) return `me/${parts[1]}`;
  return parts[0] ?? null;
};

// roles of an account (all campuses), cached a minute: "Campus Admin @Male Campus, Teacher @…"
const roleCache = new Map();
const rolesOf = async (sequelize, userId) => {
  const hit = roleCache.get(userId);
  if (hit && Date.now() - hit.at < 60000) return hit.value;
  const [campus] = await sequelize.query(
    `SELECT r.label, r.name, c.name AS campus FROM user_role_campuses u JOIN roles r ON r.id = u.role_id
     LEFT JOIN campuses c ON c.id = u.campus_id WHERE u.user_id = ? AND u.is_active = 1`, { replacements: [userId] },
  );
  const [global] = await sequelize.query(
    'SELECT r.label, r.name FROM user_global_roles g JOIN roles r ON r.id = g.role_id WHERE g.user_id = ? AND g.is_active = 1',
    { replacements: [userId] },
  );
  const [[user]] = await sequelize.query('SELECT username, first_name, last_name FROM users WHERE id = ?', { replacements: [userId] });
  const names = [...global.map((r) => r.label || r.name), ...campus.map((r) => `${r.label || r.name}${r.campus ? ` @${r.campus}` : ''}`)];
  const value = {
    roles: names.join(', ').slice(0, 300) || null,
    username: user?.username ?? null,
    name: user ? [user.first_name, user.last_name].filter(Boolean).join(' ').slice(0, 160) || null : null,
  };
  roleCache.set(userId, { at: Date.now(), value });
  return value;
};

let offUntil = 0; // the table is missing (before step 63): try again later
const write = async (req, res, st) => {
  if (Date.now() < offUntil) return;
  const { sequelize, ActivityLog } = require('../models');
  const login = st.login;
  const full = req.originalUrl.split('?')[0];
  const userId = req.user?.id ?? st.loginUserId ?? null;
  const who = userId ? await rolesOf(sequelize, userId) : { roles: null, username: null, name: null };
  const campusMatch = /\/campuses\/(\d+)/.exec(req.originalUrl);
  const campusId = Number(req.campusId) || Number(campusMatch?.[1]) || Number(req.body?.campusId) || Number(req.query?.campusId) || null;
  // the address with its numbers taken out: groups the same action ("/campuses/:id/fee-challans/:id/payments")
  const route = full.replace(/^\/api\/v1/, '').replace(/\/\d+(?=\/|$)/g, '/:id').slice(0, 240);
  try {
    await ActivityLog.create({
      user_id: userId,
      username: (who.username ?? (login ? String(req.body?.login ?? '').slice(0, 120) : null)) || null,
      user_name: who.name,
      roles: who.roles,
      campus_id: campusId,
      method: req.method,
      path: full.replace(/^\/api\/v1/, '').slice(0, 400),
      route,
      module: login ? 'sign-in' : moduleOf(full),
      status: res.statusCode,
      message: st.message ? String(st.message).slice(0, 300) : null,
      ip: String(req.headers['x-forwarded-for'] ?? req.ip ?? '').split(',')[0].trim().slice(0, 64) || null,
      user_agent: String(req.headers['user-agent'] ?? '').slice(0, 240) || null,
      duration_ms: Date.now() - st.at,
      change_count: st.count,
      changes: st.changes,
    }, { hooks: false });
  } catch (err) {
    const code = err?.parent?.code ?? err?.original?.code;
    if (code === 'ER_NO_SUCH_TABLE') { offUntil = Date.now() + 5 * 60 * 1000; return; }
    console.error('[activity log]', err.message);
  }
};

const activityMiddleware = (req, res, next) => {
  const recorded = (WRITE.has(req.method) && !SKIP.some((re) => re.test(req.path))) || (req.method === 'POST' && LOGIN.test(req.path));
  if (!recorded) return next();
  const login = req.method === 'POST' && LOGIN.test(req.path);
  const st = { at: Date.now(), changes: [], count: 0, message: null, loginUserId: null, login };
  // the answer's message (e.g. why it was refused) and, for a sign-in, who signed in
  const json = res.json.bind(res);
  res.json = (body) => {
    st.message = body?.message ?? null;
    if (login) st.loginUserId = body?.data?.user?.id ?? null;
    return json(body);
  };
  res.on('finish', () => { write(req, res, st).catch(() => {}); });
  return als.run(st, next);
};

// a change made with plain SQL (no model hooks), told to the activity log of this request
const noteActivity = (entry) => push(entry);

module.exports = { installActivityHooks, activityMiddleware, moduleOf, noteActivity };
