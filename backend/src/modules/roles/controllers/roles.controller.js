const ApiError = require('../../../utils/ApiError');
const ApiResponse = require('../../../utils/ApiResponse');
const { defineAbilityFor } = require('../../../casl/ability.factory');

// Without roleId: ALL the account's roles at that campus (plus its global roles) together, the
// same rules the server enforces. The app uses this: one workspace per campus, no role switching.
// With roleId: that one role only (older app versions).
const getAbilities = async (req, res) => {
  const { roleId, campusId } = req.query;
  const campus = campusId ? parseInt(campusId, 10) : null;
  if (campusId && !(campus > 0)) throw new ApiError(400, 'campusId must be a number');
  if (roleId && !(parseInt(roleId, 10) > 0)) throw new ApiError(400, 'roleId must be a number');

  const ability = await defineAbilityFor(req.user, campus, roleId ? parseInt(roleId, 10) : null);

  res.json(ApiResponse.success('Abilities fetched', { rules: ability.rules }));
};

module.exports = { getAbilities };
