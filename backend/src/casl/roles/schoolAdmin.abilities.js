module.exports = (can, _cannot) => {
  can('manage', 'AcademicSession');
  can('manage', 'Subject');
  can('manage', 'Student');
  // Profile → Photos: photos of students and staff of every campus (photos only).
  can('manage', 'PersonPhoto');
  // Cards & certificates: designs (incl. ones shared by every campus) and issuing, every campus.
  can('manage', ['CardTemplate', 'CardIssue']);
  can('manage', 'Enrollment');
  // Teachers' assignments: view + proformas, edit, soft delete, restore / delete permanently.
  // On HomeworkOverview (not Homework) so a teacher's `manage Homework` never passes these checks.
  can(['read', 'update', 'delete', 'restore'], 'HomeworkOverview');
  // Fees of every campus: everything (setup, concessions, collection, fines, voids, reports).
  can('manage', ['FeeHead', 'FeeStructure', 'FeeChallan', 'FeePayment', 'FeeConcession', 'FeeSettings', 'FeeReports']);
  // Finance of every campus, and the whole-school profit / loss and dashboard.
  can('manage', ['FinanceAccount', 'FinanceTransaction', 'Expense', 'ExpenseCategory', 'SalaryStructure', 'StaffAdvance', 'Payroll', 'FinanceReports']);
  // Attendance of any campus: registers and reports, view only.
  can('read', 'Attendance');
  can('read', 'AttendanceReports');
  // Examinations of any campus: view (date sheets, award lists, results, reports, papers).
  can('read', ['Exam', 'ExamMarks', 'ExamResults', 'ExamPaperFile']);
  // School exams (both campuses): settings, status, date sheet by level, roll numbers, combined results.
  can('manage', 'SchoolExam');
  can('read', ['ExamContent', 'EntryTest', 'EntryTestApplicant']);
  // Lecture: course content and the lecture log of any campus: view only.
  can('read', 'CourseMaterial');
  // Profile → Users' profile: every login account, view only.
  can('read', 'User');
  // Website: announcements and gallery pictures (page text is Super Admin only: WebsiteContent).
  can('manage', ['WebsiteAnnouncement', 'WebsiteGallery']);
};
