// PRO (Public Relations Officer, campus; client, Dec 2026): READS every record of the campus's
// STUDENTS, A to Z. Also does the front desk (27 Dec 2026: the Receptionist role was folded into
// PRO): registers entry-test applicants, takes the test fee, answers students' requests. Nothing about staff: no Staff's profile, salaries, cash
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
  // admissions: entry tests; applicants registered, edited, test fee taken (the old Receptionist desk)
  can('read', 'EntryTest');
  can(['read', 'create', 'update', 'collectFee'], 'EntryTestApplicant');
  // promotion after the final exam
  can('read', 'Promotion');
  // students' requests (leave, documents, complaints): read and answer (the old Receptionist desk)
  can(['read', 'update'], 'StudentRequest');
  // messages to the parents (WhatsApp is opened and sent by hand); no staff messages, no settings
  can(['read', 'send'], 'Message');
  // disciplinary records of STUDENTS (staff records need read Staff: discipline.service) and the
  // discipline clearance (SLC)
  can('read', ['DisciplineRecord', 'DisciplineClearance']);
};
