module.exports = (can, _cannot) => {
  can('read',   'Attendance', { scope: 'own' });   // view their own sections' registers
  can('create', 'Attendance', { scope: 'own' });   // open a new register (draft)
  can('update', 'Attendance', { scope: 'own' });   // edit a draft register / save progress
  can('submit', 'Attendance', { scope: 'own' });   // submit a draft register (lock it)
  can('read',   'Enrollment');
  can('manage', 'Homework');
  // Examinations: see exams and date sheets; enter marks and upload papers for the subjects they
  // teach (the service checks the timetable); form master remarks (checked in the service).
  can('read', 'Exam');
  can('enter', 'ExamMarks');
  can('upload', 'ExamPaperFile');
  // Chapters, syllabus, question bank and question papers of the subjects they teach.
  can('write', 'ExamContent'); // no 'read': read means every subject (office / principal)
  // Lecture: upload course PDFs, split into chapters, whiteboard, lecture log, for the classes +
  // subjects they teach in the timetable (narrowed in the service; no 'read' = every class).
  can('teach', 'CourseMaterial');
};
