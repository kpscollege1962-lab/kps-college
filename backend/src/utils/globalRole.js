const { UserGlobalRole } = require('../models');

// Does the signed-in account hold a role for the whole school (Super Admin / School Admin)?
// Used where something belongs to every campus at once (e.g. a bank account for all campuses).
const isGlobalUser = async (userId) => Boolean(userId) && (await UserGlobalRole.count({ where: { user_id: userId, is_active: 1 } })) > 0;

module.exports = { isGlobalUser };
