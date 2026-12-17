const { UserGlobalRole, UserRoleCampus, Role } = require('../models');
const ApiError = require('../utils/ApiError');

// For pages of the whole school / campus (e.g. the full timetable): an account whose only roles are
// Student or Guardian may not read them (a student reads their own: /me/...).
const PERSONAL = ['STUDENT', 'GUARDIAN'];

module.exports = async (req, _res, next) => {
  try {
    if (await UserGlobalRole.count({ where: { user_id: req.user.id, is_active: 1 } })) return next();
    const held = await UserRoleCampus.findAll({
      where: { user_id: req.user.id, is_active: 1 }, attributes: ['id'], include: [{ model: Role, as: 'role', attributes: ['name'] }],
    });
    if (held.some((r) => !PERSONAL.includes(r.role?.name))) return next();
    return next(new ApiError(403, 'Students see their own timetable only (My timetable)'));
  } catch (err) {
    return next(err);
  }
};
