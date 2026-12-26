const { TimetableTemp } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

// Which timetable a request works on (step 59): ?tempId= (or body tempId) = a temporary timetable of
// this campus, none / 0 = the normal one. Sets req.tempId (0 or the id) and req.temp.
// A DRAFT temporary timetable is seen only by whoever can manage the timetable. Needs loadAbility first.
module.exports = async (req, _res, next) => {
  const raw = req.query?.tempId ?? req.body?.tempId;
  if (raw == null || raw === '' || String(raw) === '0') { req.tempId = 0; return next(); }
  const id = Number(raw);
  if (!Number.isInteger(id) || id < 1) return next(new ApiError(422, 'Invalid temporary timetable'));
  const temp = await TimetableTemp.findOne({ where: { id, campus_id: parseInt(req.params.campusId, 10) } });
  if (!temp) return next(new ApiError(404, 'Temporary timetable not found'));
  if (temp.status !== 'issued' && !req.ability?.can('manage', 'Timetable')) {
    return next(new ApiError(403, 'This temporary timetable is not issued yet'));
  }
  req.tempId = id;
  req.temp = temp;
  return next();
};
