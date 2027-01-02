module.exports = (db) => {
  const {
    Campus, AcademicSession, ClassGroup, Section, Subject, Enrollment, User,
    Exam, ExamPaper, ExamAwardList, ExamMark, ExamCandidate, ExamPaperFile,
    CourseChapter, ExamSyllabus, QuestionBankItem, ExamQuestionPaper, ExamPaperCopy,
    EntryTest, EntryTestPaper, EntryTestApplicant, EntryTestMark, Student, SchoolExam,
    ExamExclusion, ExamFine, ClassTest, ClassTestMark, ExamRoom, ExamSeat, ExamDuty, ExamPaperMaker, Staff,
  } = db;

  // Step 38: exclusions, exam fines, class tests / quizzes, sitting plan, paper makers
  Exam.hasMany(ExamExclusion, { foreignKey: 'exam_id', as: 'exclusions' });
  ExamExclusion.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });
  ExamExclusion.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  ExamExclusion.belongsTo(Section, { foreignKey: 'section_id', as: 'section' });
  ExamExclusion.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  ExamExclusion.belongsTo(User, { foreignKey: 'created_by', as: 'createdByUser' });
  ExamFine.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });
  ExamFine.belongsTo(ExamPaper, { foreignKey: 'exam_paper_id', as: 'paper' });
  ExamFine.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  ClassTest.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  ClassTest.belongsTo(Section, { foreignKey: 'section_id', as: 'section' });
  ClassTest.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  ClassTest.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  ClassTest.hasMany(ClassTestMark, { foreignKey: 'class_test_id', as: 'marks' });
  ClassTestMark.belongsTo(ClassTest, { foreignKey: 'class_test_id', as: 'test' });
  ClassTestMark.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  ExamSeat.belongsTo(ExamRoom, { foreignKey: 'room_id', as: 'room' });
  ExamSeat.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });
  ExamDuty.belongsTo(ExamRoom, { foreignKey: 'room_id', as: 'room' });
  ExamDuty.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  ExamPaperMaker.belongsTo(Staff, { foreignKey: 'staff_id', as: 'staff' });
  ExamPaperMaker.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });

  // School exams (both campuses): one exam per campus linked by school_exam_id
  SchoolExam.hasMany(Exam, { foreignKey: 'school_exam_id', as: 'exams' });
  SchoolExam.belongsTo(AcademicSession, { foreignKey: 'session_id', as: 'session' });
  Exam.belongsTo(SchoolExam, { foreignKey: 'school_exam_id', as: 'schoolExam' });

  Exam.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  Exam.belongsTo(AcademicSession, { foreignKey: 'session_id', as: 'session' });
  Exam.hasMany(ExamPaper, { foreignKey: 'exam_id', as: 'papers' });
  Exam.hasMany(ExamCandidate, { foreignKey: 'exam_id', as: 'candidates' });

  ExamPaper.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });
  ExamPaper.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  ExamPaper.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  ExamPaper.hasMany(ExamAwardList, { foreignKey: 'exam_paper_id', as: 'awardLists' });
  ExamPaper.hasMany(ExamMark, { foreignKey: 'exam_paper_id', as: 'marks' });
  ExamPaper.hasMany(ExamPaperFile, { foreignKey: 'exam_paper_id', as: 'files' });

  ExamAwardList.belongsTo(ExamPaper, { foreignKey: 'exam_paper_id', as: 'paper' });
  ExamAwardList.belongsTo(Section, { foreignKey: 'section_id', as: 'section' });
  ExamAwardList.belongsTo(User, { foreignKey: 'submitted_by', as: 'submittedByUser' });

  ExamMark.belongsTo(ExamPaper, { foreignKey: 'exam_paper_id', as: 'paper' });
  ExamMark.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });

  ExamCandidate.belongsTo(Exam, { foreignKey: 'exam_id', as: 'exam' });
  ExamCandidate.belongsTo(Enrollment, { foreignKey: 'enrollment_id', as: 'enrollment' });

  ExamPaperFile.belongsTo(ExamPaper, { foreignKey: 'exam_paper_id', as: 'paper' });
  ExamPaperFile.belongsTo(User, { foreignKey: 'uploaded_by', as: 'uploadedByUser' });

  // Course articulation, question bank, built question papers
  CourseChapter.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  ExamSyllabus.belongsTo(ExamPaper, { foreignKey: 'exam_paper_id', as: 'paper' });
  ExamPaper.hasOne(ExamSyllabus, { foreignKey: 'exam_paper_id', as: 'syllabus' });
  QuestionBankItem.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  QuestionBankItem.belongsTo(CourseChapter, { foreignKey: 'chapter_id', as: 'chapter' });
  QuestionBankItem.belongsTo(User, { foreignKey: 'created_by', as: 'createdByUser' });
  ExamQuestionPaper.belongsTo(ExamPaper, { foreignKey: 'exam_paper_id', as: 'paper' });
  ExamPaper.hasMany(ExamQuestionPaper, { foreignKey: 'exam_paper_id', as: 'questionPapers' });
  ExamQuestionPaper.belongsTo(User, { foreignKey: 'created_by', as: 'createdByUser' });
  ExamPaperCopy.belongsTo(ExamPaper, { foreignKey: 'exam_paper_id', as: 'paper' });
  ExamPaperCopy.belongsTo(ExamQuestionPaper, { foreignKey: 'question_paper_id', as: 'questionPaper' });
  ExamQuestionPaper.hasMany(ExamPaperCopy, { foreignKey: 'question_paper_id', as: 'copies' });

  // Entry (admission) tests
  EntryTest.belongsTo(Campus, { foreignKey: 'campus_id', as: 'campus' });
  EntryTest.belongsTo(AcademicSession, { foreignKey: 'session_id', as: 'session' });
  EntryTest.hasMany(EntryTestPaper, { foreignKey: 'entry_test_id', as: 'papers' });
  EntryTest.hasMany(EntryTestApplicant, { foreignKey: 'entry_test_id', as: 'applicants' });
  EntryTestPaper.belongsTo(EntryTest, { foreignKey: 'entry_test_id', as: 'test' });
  EntryTestPaper.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  EntryTestPaper.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  EntryTestApplicant.belongsTo(EntryTest, { foreignKey: 'entry_test_id', as: 'test' });
  EntryTestApplicant.belongsTo(ClassGroup, { foreignKey: 'class_group_id', as: 'classGroup' });
  EntryTestApplicant.belongsTo(Student, { foreignKey: 'admitted_student_id', as: 'admittedStudent' });
  EntryTestApplicant.hasMany(EntryTestMark, { foreignKey: 'applicant_id', as: 'marks' });
  EntryTestMark.belongsTo(EntryTestApplicant, { foreignKey: 'applicant_id', as: 'applicant' });
  EntryTestMark.belongsTo(EntryTestPaper, { foreignKey: 'entry_test_paper_id', as: 'paper' });
};
