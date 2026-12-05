const authAssociations       = require('./auth.associations');
const rbacAssociations       = require('./rbac.associations');
const peopleAssociations     = require('./people.associations');
const academicsAssociations  = require('./academics.associations');
const campusAssociations     = require('./campus.associations');
const timetableAssociations  = require('./timetable.associations');
const attendanceAssociations = require('./attendance.associations');
const feesAssociations       = require('./fees.associations');
const homeworkAssociations = require('./homework.associations');
const rotaAssociations     = require('./rota.associations');
const financeAssociations  = require('./finance.associations');
const examAssociations     = require('./exam.associations');
const lectureAssociations  = require('./lecture.associations');

module.exports = (db) => {
  authAssociations(db);
  rbacAssociations(db);
  peopleAssociations(db);
  academicsAssociations(db);
  campusAssociations(db);
  timetableAssociations(db);
  attendanceAssociations(db);
  feesAssociations(db);
  homeworkAssociations(db);
  rotaAssociations(db);
  financeAssociations(db);
  examAssociations(db);
  lectureAssociations(db);
};