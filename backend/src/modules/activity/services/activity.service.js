const { Op, fn, col, literal } = require('sequelize');
const { ActivityLog, Campus } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// Activity log for the Super Admin / School Admin: every request that changed something (and every
// sign-in), filtered by date, person, role, module, campus, kind, failed. The changes (old → new)
// of one row come with GET /activity/:id.

const noTable = (err) => (err?.parent?.code ?? err?.original?.code) === 'ER_NO_SUCH_TABLE';
const like = (t) => ({ [Op.like]: `%${t}%` });
const KIND = {
  signin: { module: 'sign-in' },
  add: { method: 'POST', module: { [Op.ne]: 'sign-in' } },
  change: { method: { [Op.in]: ['PUT', 'PATCH'] } },
  delete: { method: 'DELETE' },
};

const whereOf = ({ from, to, q, module, campusId, role, kind, failed, userId }) => {
  const where = {};
  if (from || to) {
    where.created_at = {
      ...(from ? { [Op.gte]: new Date(`${from}T00:00:00`) } : {}),
      ...(to ? { [Op.lte]: new Date(`${to}T23:59:59.999`) } : {}),
    };
  }
  if (userId) where.user_id = userId;
  if (campusId) where.campus_id = campusId;
  if (module) where.module = module;
  if (role) where.roles = like(role);
  if (KIND[kind]) Object.assign(where, KIND[kind]);
  if (failed) where.status = { [Op.gte]: 400 };
  const text = String(q ?? '').trim();
  if (text) where[Op.or] = [{ user_name: like(text) }, { username: like(text) }, { path: like(text) }, { message: like(text) }];
  return where;
};

const rowDto = (r, campusName) => ({
  id: r.id,
  at: r.created_at,
  userId: r.user_id,
  username: r.username,
  userName: r.user_name,
  roles: r.roles,
  campusId: r.campus_id,
  campusName: campusName ?? null,
  method: r.method,
  path: r.path,
  route: r.route,
  module: r.module,
  status: r.status,
  ok: r.status != null && r.status < 400,
  message: r.message,
  ip: r.ip,
  userAgent: r.user_agent,
  durationMs: r.duration_ms,
  changeCount: r.change_count,
});

const campusNames = async () => new Map((await Campus.findAll({ attributes: ['id', 'name'], raw: true })).map((c) => [c.id, c.name]));

const listActivity = async ({ page = 1, limit = 100, ...filters }) => {
  const where = whereOf(filters);
  try {
    const [{ rows, count }, names, byModule, byUser, failed, signIns] = await Promise.all([
      ActivityLog.findAndCountAll({
        where, attributes: { exclude: ['changes'] }, order: [['created_at', 'DESC'], ['id', 'DESC']],
        limit, offset: (page - 1) * limit,
      }),
      campusNames(),
      ActivityLog.findAll({ where, attributes: ['module', [fn('COUNT', col('id')), 'n']], group: ['module'], order: [[literal('n'), 'DESC']], limit: 12, raw: true }),
      ActivityLog.findAll({
        where: { ...where, user_id: { [Op.ne]: null } },
        attributes: ['user_id', [fn('MAX', col('user_name')), 'name'], [fn('MAX', col('username')), 'username'], [fn('MAX', col('roles')), 'roles'], [fn('COUNT', col('id')), 'n']],
        group: ['user_id'], order: [[literal('n'), 'DESC']], limit: 12, raw: true,
      }),
      ActivityLog.count({ where: { ...where, status: { [Op.gte]: 400 } } }),
      ActivityLog.count({ where: { ...where, module: 'sign-in', status: { [Op.lt]: 400 } } }),
    ]);
    return {
      rows: rows.map((r) => rowDto(r, names.get(r.campus_id))),
      total: count,
      page,
      limit,
      summary: {
        total: count,
        failed,
        signIns,
        byModule: byModule.map((m) => ({ module: m.module, count: Number(m.n) })),
        byUser: byUser.map((u) => ({ userId: u.user_id, name: u.name, username: u.username, roles: u.roles, count: Number(u.n) })),
      },
      ready: true,
    };
  } catch (err) {
    if (noTable(err)) return { rows: [], total: 0, page, limit, summary: null, ready: false };
    throw err;
  }
};

const getActivity = async ({ id }) => {
  let r;
  try {
    r = await ActivityLog.findByPk(id);
  } catch (err) {
    if (noTable(err)) throw new ApiError(404, 'Not found');
    throw err;
  }
  if (!r) throw new ApiError(404, 'Not found');
  const names = await campusNames();
  return { ...rowDto(r, names.get(r.campus_id)), changes: r.changes };
};

module.exports = { listActivity, getActivity };
