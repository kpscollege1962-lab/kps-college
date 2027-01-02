module.exports = (can, _cannot) => {
  can('manage', 'CampusSettings');
  can('read', 'User');
  can('read', 'Promotion');   // promotion after the final exam: sees it; promoting = Super Admin / School Admin (step 60)        // Users' profile: the login accounts of this campus (read only)
  can('manage', 'Staff');
  // Profile → Photos: photos of the campus's students and staff (photos only, no other student edits).
  can('manage', 'PersonPhoto');
  // Cards & certificates of this campus: designs and issuing to its students / staff.
  can('manage', ['CardTemplate', 'CardIssue']);
  can('manage', 'Timetable');
  can('manage', 'Rota');      // assign / issue the daily rota (arrangement for absent teachers)
  can('manage', 'ClassGroup');
  can('manage', 'ClassTeacherAssignment');
  can('manage', 'Attendance');
  can('manage', 'AttendanceReports');
  can('manage', 'FeeHead');
  can('manage', 'FeeStructure');
  can('manage', 'FeeChallan');
  can('manage', 'FeePayment');
  can('manage', 'FeeConcession');
  can('manage', 'FeeSettings');
  can('manage', 'FeeReports');
  can('manage', 'FeeClearance'); // close / reopen a student's fee account (SLC)
  // Finance of the campus: accounts, expenses (approve), payroll (approve, pay), reports.
  can('manage', ['FinanceAccount', 'FinanceTransaction', 'Expense', 'ExpenseCategory', 'SalaryStructure', 'StaffAdvance', 'Payroll', 'FinanceReports']);
  // Teachers' assignments at this campus: view + proformas, edit, soft delete, restore / delete
  // permanently. Campus-scoped like every rule here (only granted at the admin's own campus).
  can(['read', 'update', 'delete', 'restore'], 'HomeworkOverview');
  // Examinations of the campus: everything the Exam Controller does.
  can('manage', ['Exam', 'ExamMarks', 'ExamResults', 'ExamPaperFile']);
  can('manage', ['ExamContent', 'EntryTest', 'EntryTestApplicant']); // incl. admit applicants
  can('manage', ['ClassTest', 'ExamFine']); // step 38: class tests, exam fines (incl. waive)
  // Lecture: every class's course content (upload, chapters, hide, delete / restore), lecture log.
  can('manage', 'CourseMaterial');
  // Student portal: notices / alerts for the campus, and students' requests (leave, complaints,
  // documents): answer, approve / reject.
  can('manage', ['Notice', 'StudentRequest']);
  // messages to parents and staff of the campus (the settings are the school's: Super / School Admin)
  can(['read', 'send'], 'Message');
  // Students and enrollments of the campus: add, edit, photos, register entries, enroll / promote
  // (the campus is the student's own: middlewares/scopedAbility.js).
  can('manage', ['Student', 'Enrollment']);
  // Users' profile: the campus's accounts (passwords, usernames, campus roles, new accounts); never
  // admin accounts, accounts working at another campus, or the Campus Admin role (users service).
  can('manage', 'User');
  // Library of the campus: everything, incl. waiving a fine.
  can('manage', 'Library');
  // Discipline: the campus's rules (add / edit), the records (view; the Chief Proctor adds them),
  // the discipline clearance (view; the Chief Proctor closes it).
  can(['create', 'update'], 'DisciplineRule');
  can('read', ['DisciplineRecord', 'DisciplineClearance']);
};