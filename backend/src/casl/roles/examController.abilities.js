module.exports = (can, _cannot) => {
  // Runs the examinations of the campus: exams, date sheets, roll numbers, every award list
  // (enter, unlock), results (publish), papers (approve, share model papers), reports.
  can('manage', ['Exam', 'ExamMarks', 'ExamResults', 'ExamPaperFile']);
  // Course articulation, question bank, question papers (approve); entry tests and applicants
  // (register, marks, result) but not the admission itself (Campus Admin decides).
  can('manage', ['ExamContent', 'EntryTest']);
  can(['read', 'create', 'update', 'collectFee'], 'EntryTestApplicant');
  can('read', 'Enrollment');
  // Lecture: course content and the lecture log (to match papers with what was taught): view only.
  can('read', 'CourseMaterial');
};
