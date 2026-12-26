const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { listMyTimetable } = require('../services/myTimetable.service');
const { issuedTempOn } = require('../../timetable/utils/board');
const { localToday } = require('../../rota/utils/localDate');

// entries = today's timetable (a temporary timetable when one is issued for today);
// postingEntries = the normal timetable on such a day (classwork / homework follow the normal
// timetable), else null; temp = { id, title, reason } of today's temporary timetable or null.
const listCtrl = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['query'] });
  const id = parseInt(campusId);
  const temp = await issuedTempOn(id, localToday());
  const entries = await listMyTimetable(req.user.id, id);
  const postingEntries = temp ? await listMyTimetable(req.user.id, id, { useTemp: false }) : null;
  res.json(ApiResponse.success('Timetable fetched', {
    entries,
    postingEntries,
    temp: temp ? { id: temp.id, title: temp.title, reason: temp.reason } : null,
  }));
};

module.exports = { list: listCtrl };
