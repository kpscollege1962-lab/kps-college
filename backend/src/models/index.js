const { sequelize } = require('../config/database');
const { installPersonTitles } = require('../utils/personTitle');
const { installClassOrdinals } = require('../utils/classOrdinal');

// Every person's name reads "Mr. NAME" / "Miss NAME" by gender, for every model with a `gender`
// column, now and in future. Must run before any model is defined. See utils/personTitle.js.
installPersonTitles(sequelize);
installClassOrdinals(sequelize); // "3rd" reads "3ʳᵈ" everywhere (utils/classOrdinal.js)

// ── Model factories ───────────────────────────────────────────────────────────
const defineUser               = require('./user.model');
const definePasswordResetToken = require('./passwordResetToken.model');
const defineCampus             = require('./campus.model');
const defineRole               = require('./role.model');
const defineUserRoleCampus     = require('./userRoleCampus.model');
const defineUserGlobalRole     = require('./userGlobalRole.model');
const defineAcademicSession    = require('./academicSession.model');
const defineStudent            = require('./student.model');
const defineStudentContact         = require('./studentContact.model');
const defineStudentRegisterEntry   = require('./studentRegisterEntry.model');
const defineStaff              = require('./staff.model');
const defineStaffPhone         = require('./staffPhone.model');
const defineStaffQualification = require('./staffQualification.model');
const defineStaffPosting       = require('./staffPosting.model');
const defineGuardian           = require('./guardian.model');
const defineGuardianStudent    = require('./guardianStudent.model');
const defineClassGroup         = require('./classGroup.model');
const defineSection            = require('./section.model');
const defineEnrollment         = require('./enrollment.model');
const defineClassTeacherAssignment = require('./classTeacherAssignment.model');
const defineInvitation         = require('./invitation.model');
const defineSchoolSettings     = require('./schoolSettings.model');
const defineCampusSettings     = require('./campusSettings.model');
const defineSubject            = require('./subject.model');
const defineTimetablePeriod       = require('./timetablePeriod.model');
const defineTimetablePeriodTiming = require('./timetablePeriodTiming.model');
const defineTimetableSlot         = require('./timetableSlot.model');
const defineTimetableTemp         = require('./timetableTemp.model');
const defineTimetableTempDay      = require('./timetableTempDay.model');
const definePromotion             = require('./promotion.model');
const defineDisciplineRule = require('./disciplineRule.model');
const defineDisciplineRecord = require('./disciplineRecord.model');
const defineDisciplineClearance = require('./disciplineClearance.model');
const defineActivityLog = require('./activityLog.model');
const defineReportLook = require('./reportLook.model');
const defineAttendanceSession      = require('./attendanceSession.model');
const defineAttendanceRecord       = require('./attendanceRecord.model');
const defineFeeHead        = require('./feeHead.model');
const defineFeeStructure   = require('./feeStructure.model');
const defineFeeChallan     = require('./feeChallan.model');
const defineFeeChallanItem = require('./feeChallanItem.model');
const defineFeePayment     = require('./feePayment.model');
const defineCampusFeeSettings = require('./campusFeeSettings.model');
const defineStudentConcession = require('./studentConcession.model');
const defineFinanceAccount = require('./financeAccount.model');
const defineFinanceTransaction = require('./financeTransaction.model');
const defineExpenseCategory = require('./expenseCategory.model');
const defineExpense = require('./expense.model');
const defineStaffSalaryStructure = require('./staffSalaryStructure.model');
const defineStaffAdvance = require('./staffAdvance.model');
const definePayrollRun = require('./payrollRun.model');
const definePayslip = require('./payslip.model');
const defineHomework           = require('./homework.model');
const defineHomeworkSubmission = require('./homeworkSubmission.model');
const defineHomeworkDayQuote   = require('./homeworkDayQuote.model');
const defineUserSignature      = require('./userSignature.model');
const defineDocSignature       = require('./docSignature.model');
const defineDmcCode            = require('./dmcCode.model');
const defineCampusStamp        = require('./campusStamp.model');
const defineDmcIssue           = require('./dmcIssue.model');
const defineRotaDay            = require('./rotaDay.model');
const defineRotaAbsence        = require('./rotaAbsence.model');
const defineRotaEntry          = require('./rotaEntry.model');
const defineExam = require('./exam.model');
const defineSchoolExam = require('./schoolExam.model');
const defineExamPaper = require('./examPaper.model');
const defineExamAwardList = require('./examAwardList.model');
const defineExamMark = require('./examMark.model');
const defineExamCandidate = require('./examCandidate.model');
const defineExamPaperFile = require('./examPaperFile.model');
const defineExamExclusion = require('./examExclusion.model');
const defineExamFine = require('./examFine.model');
const defineClassTest = require('./classTest.model');
const defineClassTestMark = require('./classTestMark.model');
const defineExamRoom = require('./examRoom.model');
const defineExamSeat = require('./examSeat.model');
const defineExamDuty = require('./examDuty.model');
const defineExamPaperMaker = require('./examPaperMaker.model');
const defineSubjectLevelPaper = require('./subjectLevelPaper.model');
const defineExamPaperTeacher = require('./examPaperTeacher.model');
const defineFeeOpeningBalance = require('./feeOpeningBalance.model');
const defineFeeClearance = require('./feeClearance.model');
const defineStudentFeeItem = require('./studentFeeItem.model');
const defineCourseMaterial = require('./courseMaterial.model');
const defineCourseMaterialChapter = require('./courseMaterialChapter.model');
const defineLectureBoard = require('./lectureBoard.model');
const defineLectureBoardPage = require('./lectureBoardPage.model');
const defineLectureLog = require('./lectureLog.model');
const defineSyllabusPlan = require('./syllabusPlan.model');
const defineSyllabusPlanItem = require('./syllabusPlanItem.model');
const defineWebsiteAnnouncement = require('./websiteAnnouncement.model');
const defineWebsiteGalleryPhoto = require('./websiteGalleryPhoto.model');
const defineWebsiteContent = require('./websiteContent.model');
const defineCardTemplate = require('./cardTemplate.model');
const defineCardIssue = require('./cardIssue.model');
const defineCardIssueItem = require('./cardIssueItem.model');
const definePortalNotice = require('./portalNotice.model');
const defineStudentRequest = require('./studentRequest.model');
const defineTodoItem = require('./todoItem.model');
const defineLibraryBook = require('./libraryBook.model');
const defineLibraryCopy = require('./libraryCopy.model');
const defineLibraryLoan = require('./libraryLoan.model');
const defineLibrarySetting = require('./librarySetting.model');
const defineCardTemplateUse = require('./cardTemplateUse.model');
const defineCourseChapter = require('./courseChapter.model');
const defineExamSyllabus = require('./examSyllabus.model');
const defineQuestionBankItem = require('./questionBankItem.model');
const defineExamQuestionPaper = require('./examQuestionPaper.model');
const defineExamPaperCopy = require('./examPaperCopy.model');
const defineMessage = require('./message.model');
const defineMessageSetting = require('./messageSetting.model');
const defineEntryTest = require('./entryTest.model');
const defineEntryTestPaper = require('./entryTestPaper.model');
const defineEntryTestApplicant = require('./entryTestApplicant.model');
const defineEntryTestMark = require('./entryTestMark.model');

// ── Initialize models ─────────────────────────────────────────────────────────
const User               = defineUser(sequelize);
const PasswordResetToken = definePasswordResetToken(sequelize);
const Campus             = defineCampus(sequelize);
const Role               = defineRole(sequelize);
const UserRoleCampus     = defineUserRoleCampus(sequelize);
const UserGlobalRole     = defineUserGlobalRole(sequelize);
const AcademicSession    = defineAcademicSession(sequelize);
const Student            = defineStudent(sequelize);
const StudentContact         = defineStudentContact(sequelize);
const StudentRegisterEntry   = defineStudentRegisterEntry(sequelize);
const Staff              = defineStaff(sequelize);
const StaffPhone         = defineStaffPhone(sequelize);
const StaffQualification = defineStaffQualification(sequelize);
const StaffPosting       = defineStaffPosting(sequelize);
const Guardian           = defineGuardian(sequelize);
const GuardianStudent    = defineGuardianStudent(sequelize);
const ClassGroup         = defineClassGroup(sequelize);
const Section            = defineSection(sequelize);
const Enrollment         = defineEnrollment(sequelize);
const ClassTeacherAssignment = defineClassTeacherAssignment(sequelize);
const Invitation         = defineInvitation(sequelize);
const SchoolSettings     = defineSchoolSettings(sequelize);
const CampusSettings     = defineCampusSettings(sequelize);
const Subject            = defineSubject(sequelize);
const TimetablePeriod       = defineTimetablePeriod(sequelize);
const TimetablePeriodTiming = defineTimetablePeriodTiming(sequelize);
const TimetableSlot         = defineTimetableSlot(sequelize);
const TimetableTemp         = defineTimetableTemp(sequelize);
const TimetableTempDay      = defineTimetableTempDay(sequelize);
const Promotion             = definePromotion(sequelize);
const DisciplineRule = defineDisciplineRule(sequelize);
const DisciplineRecord = defineDisciplineRecord(sequelize);
const DisciplineClearance = defineDisciplineClearance(sequelize);
const ActivityLog = defineActivityLog(sequelize);
const ReportLook = defineReportLook(sequelize);
const AttendanceSession      = defineAttendanceSession(sequelize);
const AttendanceRecord       = defineAttendanceRecord(sequelize);
const FeeHead        = defineFeeHead(sequelize);
const FeeStructure   = defineFeeStructure(sequelize);
const FeeChallan     = defineFeeChallan(sequelize);
const FeeChallanItem = defineFeeChallanItem(sequelize);
const FeePayment     = defineFeePayment(sequelize);
const CampusFeeSettings = defineCampusFeeSettings(sequelize);
const StudentConcession = defineStudentConcession(sequelize);
const FinanceAccount = defineFinanceAccount(sequelize);
const FinanceTransaction = defineFinanceTransaction(sequelize);
const ExpenseCategory = defineExpenseCategory(sequelize);
const Expense = defineExpense(sequelize);
const StaffSalaryStructure = defineStaffSalaryStructure(sequelize);
const StaffAdvance = defineStaffAdvance(sequelize);
const PayrollRun = definePayrollRun(sequelize);
const Payslip = definePayslip(sequelize);
const Homework           = defineHomework(sequelize);
const HomeworkSubmission = defineHomeworkSubmission(sequelize);
const HomeworkDayQuote   = defineHomeworkDayQuote(sequelize);
const UserSignature      = defineUserSignature(sequelize);
const DocSignature       = defineDocSignature(sequelize);
const DmcCode            = defineDmcCode(sequelize);
const CampusStamp        = defineCampusStamp(sequelize);
const DmcIssue           = defineDmcIssue(sequelize);
const RotaDay            = defineRotaDay(sequelize);
const RotaAbsence        = defineRotaAbsence(sequelize);
const RotaEntry          = defineRotaEntry(sequelize);
const Exam = defineExam(sequelize);
const SchoolExam = defineSchoolExam(sequelize);
const ExamPaper = defineExamPaper(sequelize);
const ExamAwardList = defineExamAwardList(sequelize);
const ExamMark = defineExamMark(sequelize);
const ExamCandidate = defineExamCandidate(sequelize);
const ExamPaperFile = defineExamPaperFile(sequelize);
const ExamExclusion = defineExamExclusion(sequelize);
const ExamFine = defineExamFine(sequelize);
const ClassTest = defineClassTest(sequelize);
const ClassTestMark = defineClassTestMark(sequelize);
const ExamRoom = defineExamRoom(sequelize);
const ExamSeat = defineExamSeat(sequelize);
const ExamDuty = defineExamDuty(sequelize);
const ExamPaperMaker = defineExamPaperMaker(sequelize);
const SubjectLevelPaper = defineSubjectLevelPaper(sequelize);
const ExamPaperTeacher = defineExamPaperTeacher(sequelize);
const FeeOpeningBalance = defineFeeOpeningBalance(sequelize);
const FeeClearance = defineFeeClearance(sequelize);
const StudentFeeItem = defineStudentFeeItem(sequelize);
const CourseMaterial = defineCourseMaterial(sequelize);
const CourseMaterialChapter = defineCourseMaterialChapter(sequelize);
const LectureBoard = defineLectureBoard(sequelize);
const LectureBoardPage = defineLectureBoardPage(sequelize);
const LectureLog = defineLectureLog(sequelize);
const SyllabusPlan = defineSyllabusPlan(sequelize);
const SyllabusPlanItem = defineSyllabusPlanItem(sequelize);
const WebsiteAnnouncement = defineWebsiteAnnouncement(sequelize);
const WebsiteGalleryPhoto = defineWebsiteGalleryPhoto(sequelize);
const WebsiteContent = defineWebsiteContent(sequelize);
const CardTemplate = defineCardTemplate(sequelize);
const CardIssue = defineCardIssue(sequelize);
const CardIssueItem = defineCardIssueItem(sequelize);
const PortalNotice = definePortalNotice(sequelize);
const StudentRequest = defineStudentRequest(sequelize);
const TodoItem = defineTodoItem(sequelize);
const LibraryBook = defineLibraryBook(sequelize);
const LibraryCopy = defineLibraryCopy(sequelize);
const LibraryLoan = defineLibraryLoan(sequelize);
const LibrarySetting = defineLibrarySetting(sequelize);
const CardTemplateUse = defineCardTemplateUse(sequelize);
const CourseChapter = defineCourseChapter(sequelize);
const ExamSyllabus = defineExamSyllabus(sequelize);
const QuestionBankItem = defineQuestionBankItem(sequelize);
const ExamQuestionPaper = defineExamQuestionPaper(sequelize);
const ExamPaperCopy = defineExamPaperCopy(sequelize);
const Message = defineMessage(sequelize);
const MessageSetting = defineMessageSetting(sequelize);
const EntryTest = defineEntryTest(sequelize);
const EntryTestPaper = defineEntryTestPaper(sequelize);
const EntryTestApplicant = defineEntryTestApplicant(sequelize);
const EntryTestMark = defineEntryTestMark(sequelize);

// ── Register & export ─────────────────────────────────────────────────────────
const db = {
  sequelize,
  User,
  PasswordResetToken,
  Campus,
  Role,
  UserRoleCampus,
  UserGlobalRole,
  AcademicSession,
  Student,
  StudentContact,
  StudentRegisterEntry,
  Staff,
  StaffPhone,
  StaffQualification,
  StaffPosting,
  Guardian,
  GuardianStudent,
  ClassGroup,
  Section,
  Enrollment,
  ClassTeacherAssignment,
  Invitation,
  SchoolSettings,
  CampusSettings,
  Subject,
  TimetablePeriod,
  TimetablePeriodTiming,
  TimetableSlot,
  TimetableTemp,
  TimetableTempDay,
  Promotion,
  DisciplineRule,
  DisciplineRecord,
  DisciplineClearance,
  ActivityLog,
  ReportLook,
  AttendanceSession,
  AttendanceRecord,
  FeeHead,
  FeeStructure,
  FeeChallan,
  FeeChallanItem,
  FeePayment,
  CampusFeeSettings,
  StudentConcession,
  FinanceAccount,
  FinanceTransaction,
  ExpenseCategory,
  Expense,
  StaffSalaryStructure,
  StaffAdvance,
  PayrollRun,
  Payslip,
  Homework,
  HomeworkSubmission,
  HomeworkDayQuote,
  UserSignature,
  DocSignature,
  DmcCode,
  CampusStamp,
  DmcIssue,
  RotaDay,
  RotaAbsence,
  RotaEntry,
  Exam,
  SchoolExam,
  ExamPaper,
  ExamAwardList,
  ExamMark,
  ExamCandidate,
  ExamPaperFile,
  ExamExclusion,
  ExamFine,
  ClassTest,
  ClassTestMark,
  ExamRoom,
  ExamSeat,
  ExamDuty,
  ExamPaperMaker,
  SubjectLevelPaper,
  ExamPaperTeacher,
  FeeOpeningBalance,
  FeeClearance,
  StudentFeeItem,
  CourseMaterial,
  CourseMaterialChapter,
  LectureBoard,
  LectureBoardPage,
  LectureLog,
  SyllabusPlan,
  SyllabusPlanItem,
  WebsiteAnnouncement,
  WebsiteGalleryPhoto,
  WebsiteContent,
  CardTemplate,
  CardIssue,
  CardIssueItem,
  PortalNotice,
  StudentRequest,
  TodoItem,
  LibraryBook,
  LibraryCopy,
  LibraryLoan,
  LibrarySetting,
  CardTemplateUse,
  CourseChapter,
  ExamSyllabus,
  QuestionBankItem,
  ExamQuestionPaper,
  ExamPaperCopy,
  Message,
  MessageSetting,
  EntryTest,
  EntryTestPaper,
  EntryTestApplicant,
  EntryTestMark,
};

// ── Wire up associations (runs after all models are loaded) ───────────────────
require('./associations/index')(db);

// Activity log: every change made through a request (who, old → new). See utils/activityLog.js.
require('../utils/activityLog').installActivityHooks(sequelize);

module.exports = db;
