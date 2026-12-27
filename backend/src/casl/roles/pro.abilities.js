// PRO (Public Relations Officer, campus; client, Dec 2026): READS every record of the campus's
// STUDENTS, A to Z, and changes nothing. Nothing about staff: no Staff's profile, salaries, cash
// book / expenses, lecture content, question papers / question bank, library (staff loans too).
// Given per campus or at both campuses (account popup → "Both campuses").
module.exports = (can, _cannot) => {
  // Students' profile (details, contacts, class, admission)
  can('read', 'Student');
  // attendance: every class's register, absentees with the parents' phones, monthly records
  can('read', ['Attendance', 'AttendanceReports']);
  // classwork / homework / special assignments of every class, the proformas
  can('read', 'HomeworkOverview');
  // fees: challans, payments, receipts, concessions, defaulters, fee clearance (SLC)
  can('read', ['FeeHead', 'FeeStructure', 'FeeSettings', 'FeeChallan', 'FeePayment', 'FeeConcession', 'FeeReports', 'FeeClearance']);
  // examinations: date sheets, roll numbers, award lists, results / DMCs, gazette, progress,
  // class tests, exam fines (no question papers, no question bank)
  can('read', ['Exam', 'ExamMarks', 'ExamResults', 'ClassTest', 'ExamFine']);
  // admissions: entry tests and their applicants
  can('read', ['EntryTest', 'EntryTestApplicant']);
  // promotion after the final exam
  can('read', 'Promotion');
  // students' requests (leave, documents, complaints): read only
  can('read', 'StudentRequest');
  // disciplinary records of STUDENTS (staff records need read Staff: discipline.service) and the
  // discipline clearance (SLC)
  can('read', ['DisciplineRecord', 'DisciplineClearance']);
};
