module.exports = (can, _cannot) => {
  // Teachers' assignments at this campus: view and proformas only.
  can('read', 'HomeworkOverview');
  // The daily rota (arrangement for absent teachers): view only.
  can('read', 'Rota');
  can('read', 'Promotion');   // who was promoted / stayed (step 60)
  // Cards & certificates: view designs and what was issued.
  can('read', ['CardTemplate', 'CardIssue']);
  // Attendance: every class's register and the reports (absentees, reasons, parent phones): view only.
  can('read', 'Attendance');
  can('read', 'AttendanceReports');
  // Fees: view only (challans, payments, concessions, reports).
  can('read', ['FeeHead', 'FeeStructure', 'FeeSettings', 'FeeChallan', 'FeePayment', 'FeeConcession', 'FeeReports', 'FeeClearance']);
  // Finance: view only.
  can('read', ['FinanceAccount', 'FinanceTransaction', 'Expense', 'SalaryStructure', 'StaffAdvance', 'Payroll', 'FinanceReports']);
  // Examinations: view everything (date sheets, award lists, results, reports, papers).
  can('read', ['Exam', 'ExamMarks', 'ExamResults', 'ExamPaperFile']);
  can('read', ['ExamContent', 'EntryTest', 'EntryTestApplicant']);
  can('read', ['ClassTest', 'ExamFine']); // step 38
  // Lecture: course content and the lecture log, class / subject / teacher-wise: view only.
  can('read', 'CourseMaterial');
  // Student portal: notices for the campus, and students' requests (leave, complaints, documents).
  can('manage', ['Notice', 'StudentRequest']);
  can('read', 'Message'); // messages to parents and staff: see what was sent
  // Students' profile and Staff's profile of the campus: view.
  can('read', ['Student', 'Staff']);
  // Library of the campus: view (stock, loans, fines, summary).
  can('read', 'Library');
  // Discipline: the records on students' / staff profiles and the discipline clearance: view only.
  can('read', ['DisciplineRecord', 'DisciplineClearance']);
};
