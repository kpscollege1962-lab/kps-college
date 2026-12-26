// Which timetable a query reads (step 59). Periods and slots carry temp_id:
//   0  = the campus's normal timetable (every query outside the temporary timetable pages says temp_id: 0)
//   id = a temporary timetable (timetable_temps.id) made for one date or a few dates.
const { TimetableTemp, TimetableTempDay } = require('../../../models');

const NORMAL = 0;

// The ISSUED temporary timetable in force at a campus on a date (YYYY-MM-DD), or null.
const issuedTempOn = async (campusId, date) => {
  if (!campusId || !date) return null;
  const day = await TimetableTempDay.findOne({
    where: { campus_id: campusId, date },
    include: [{ model: TimetableTemp, as: 'temp', required: true, where: { status: 'issued' } }],
  });
  return day?.temp ?? null;
};

module.exports = { NORMAL, issuedTempOn };
