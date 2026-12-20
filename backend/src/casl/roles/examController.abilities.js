module.exports = (can, _cannot) => {
  // Runs the examinations of the campus: exams, date sheets, roll numbers, every award list
  // (enter, unlock), results (publish), papers (approve, share model papers), reports.
  can('manage', ['Exam', 'ExamMarks', 'ExamResults', 'ExamPaperFile']);
  // Course articulation, question bank, question papers (approve); entry tests and applicants
  // (register, marks, result) but not the admission itself (Campus Admin decides).
  can('manage', ['ExamContent', 'EntryTest']);
  // Step 38: every class test / quiz; exam fines (record, collect into the cash book, remove an
  // unpaid one; waiving is the Campus Admin's).
  can('manage', 'ClassTest');
  can(['read', 'create', 'collect', 'delete'], 'ExamFine');
  can(['read', 'create', 'update', 'collectFee'], 'EntryTestApplicant');
  can('read', 'Enrollment');
  // Lecture: course content and the lecture log (to match papers with what was taught): view only.
  can('read', 'CourseMaterial');
};
