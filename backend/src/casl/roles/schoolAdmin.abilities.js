// School Admin: every right in the software at every campus (students, staff, classes, timetable,
// rota, attendance, fees, finance, payroll, exams, lecture, cards, website news / gallery, user
// accounts...) EXCEPT what belongs to the Super Admin alone:
//   - creating / changing / removing campuses (the school itself), the school settings and the
//     campus settings (branding, letterheads, timings...), the website page text;
//   - code and database (outside the app: server access).
// Admin accounts (Super Admin / School Admin) are protected in the users service: only the Super
// Admin creates School Admins, gives / takes the role, or changes those accounts.
const WRITE = ['create', 'update', 'delete'];

module.exports = (can, cannot) => {
  can('manage', 'all');
  cannot(WRITE, 'Campus');
  cannot(WRITE, 'CampusSettings');
  cannot(WRITE, 'SchoolSettings');
  cannot(WRITE, 'WebsiteContent');
};
