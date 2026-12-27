const { Exam, ExamPaper, ExamPaperFile, ExamCandidate, ExamSeat, ExamRoom, Subject, Campus, ClassGroup, Section, Student, Enrollment, AcademicSession } = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const ApiError = require('../../../utils/ApiError');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');
const { num, passMarksOf } = require('../utils/examRules');
const { examDto } = require('./exams.service');
const { classResults, sessionCards, overallRemarks } = require('./results.service');
const { approvedSyllabiForClass } = require('./courseContent.service');
const { exclusionsOf } = require('../utils/exclusions');
const { seatLabel } = require('./sittingPlan.service');

const day = (d) => (d ? String(d).slice(0, 10) : null);
const time = (t) => (t ? String(t).slice(0, 5) : null);
const VISIBLE = ['scheduled', 'marking', 'published'];

// Exams belong to the ENROLLMENT (user, 27 Dec 2026): after promotion the student's old enrollment
// (completed / passed out) still has its exams and DMCs. The student's enrollments that sat a
// session, newest first (the active one, else the latest); `limit` = how many sessions are shown.
const myEnrollments = async (userId, limit = 2) => {
  const student = await Student.findOne({ where: { user_id: userId } });
  if (!student) throw new ApiError(403, 'No student record is linked to this account');
  const rows = await Enrollment.findAll({
    where: { student_id: student.id, status: STUDIED_SESSION },
    include: [{ model: AcademicSession, as: 'session', required: true, attributes: ['id', 'name', 'start_date'] }],
    order: [[{ model: AcademicSession, as: 'session' }, 'start_date', 'DESC'], ['id', 'DESC']],
  });
  if (!rows.length) throw new ApiError(404, 'You are not enrolled in any session');
  const active = rows.find((e) => e.status === 'active');
  const list = active ? [active, ...rows.filter((e) => e !== active)] : rows;
  return { student, enrollments: list.slice(0, limit) };
};

// Student → My exams: the exams of their class (once the date sheet is out) with the date sheet,
// roll number, model papers shared with them and, when published, their result. Exams of the
// current enrollment first, then of the previous session's (before / after promotion).
const listMyExams = async (userId) => {
  const { student, enrollments } = await myEnrollments(userId);
  const out = [];
  for (const enrollment of enrollments) out.push(...await examsOfEnrollment(enrollment));
  const enrollment = enrollments[0];
  const [cls, section, campus] = await Promise.all([
    ClassGroup.findByPk(enrollment.class_group_id, { attributes: ['id', 'name'] }),
    Section.findByPk(enrollment.section_id, { attributes: ['id', 'name'] }),
    Campus.findByPk(enrollment.campus_id, { attributes: ['id', 'name'] }),
  ]);
  return {
    student: { fullName: student.full_name, fatherName: student.father_name, grNo: student.gr_no, dateOfBirth: day(student.date_of_birth), photoUrl: student.photo_url ?? null },
    classInfo: { classGroupId: cls?.id, className: cls?.name, sectionId: section?.id, sectionName: section?.name, classNo: enrollment.class_no },
    campus: { id: campus?.id, name: campus?.name },
    exams: out,
  };
};

const examsOfEnrollment = async (enrollment) => {
  const exams = await Exam.findAll({
    where: { campus_id: enrollment.campus_id, session_id: enrollment.session_id, status: VISIBLE },
    order: [['start_date', 'DESC'], ['id', 'DESC']],
  });
  if (!exams.length) return [];
  const [cls, section] = await Promise.all([
    ClassGroup.findByPk(enrollment.class_group_id, { attributes: ['id', 'name'] }),
    Section.findByPk(enrollment.section_id, { attributes: ['id', 'name'] }),
  ]);
  // students see a result only once their class's DMCs are signed, approved and issued (step 54)
  const { issuedExamIds } = require('../../signatures/services/signatures.service');
  const issued = await issuedExamIds(exams.filter((e) => e.status === 'published').map((e) => e.id), enrollment.class_group_id);
  const out = [];
  for (const exam of exams) {
    const papers = await ExamPaper.findAll({
      where: { exam_id: exam.id, class_group_id: enrollment.class_group_id },
      include: [
        { model: Subject, as: 'subject', attributes: ['id', 'name'] },
        { model: ExamPaperFile, as: 'files', required: false, where: { shared_with_students: true } },
      ],
      order: [['paper_date', 'ASC'], ['start_time', 'ASC'], ['id', 'ASC']],
    });
    if (!papers.length) continue;
    // left out of this exam (step 38): the date sheet stays, no roll number / admit card / result
    const leftOut = (await exclusionsOf(exam.id)).ruleOf(enrollment);
    const candidate = leftOut ? null : await ExamCandidate.findOne({ where: { exam_id: exam.id, enrollment_id: enrollment.id } });
    const syllabi = await approvedSyllabiForClass(exam, enrollment.class_group_id);
    // the sitting plan (step 38): where the student sits
    // step 45: the whole-exam seat, and per written paper day the seat of that day when some day has
    // its own plan (seats shuffled day by day)
    const mySeats = leftOut ? [] : await ExamSeat.findAll({ where: { exam_id: exam.id, enrollment_id: enrollment.id }, include: [{ model: ExamRoom, as: 'room' }] });
    const seat = mySeats.find((x) => x.plan_day === 'all') ?? null;
    const ownDays = leftOut ? [] : (await ExamSeat.findAll({ where: { exam_id: exam.id }, attributes: ['plan_day'], group: ['plan_day'], raw: true }))
      .map((r) => r.plan_day).filter((d) => d !== 'all');
    const seatText = (x) => (x?.room ? seatLabel(x.room, x.row_no, x.col_no, x.seat_no) : null);
    const daySeats = ownDays.length
      ? [...new Set(papers.filter((p) => p.paper_mode !== 'oral' && p.paper_date).map((p) => day(p.paper_date)))].sort().map((date) => ({
        date, label: seatText(ownDays.includes(date) ? mySeats.find((x) => x.plan_day === date) : seat),
      }))
      : null;
    out.push({
      ...examDto(exam),
      rollNo: candidate?.roll_no ?? null,
      seat: seat?.room ? { room: seat.room.name, label: seatLabel(seat.room, seat.row_no, seat.col_no, seat.seat_no) } : null,
      daySeats,
      excluded: leftOut ? { reason: leftOut.reason ?? null } : null,
      papers: papers.map((p) => ({
        id: p.id,
        subject: p.subject?.name,
        date: day(p.paper_date),
        startTime: time(p.start_time),
        durationMinutes: p.duration_minutes,
        totalMarks: num(p.total_marks),
        passMarks: passMarksOf(p, exam),
        note: p.note,
        postponedFrom: p.postponed_from && day(p.postponed_from) !== day(p.paper_date) ? day(p.postponed_from) : null,
        postponeReason: p.postponed_from && day(p.postponed_from) !== day(p.paper_date) ? p.postpone_reason : null,
        files: (p.files ?? []).map((f) => ({ id: f.id, kind: f.kind, fileUrl: f.file_url, fileName: f.file_name, note: f.note })),
        // course articulation: what the paper covers (approved by the exam office)
        syllabus: syllabi.get(p.id) ?? null,
      })),
      resultPublished: exam.status === 'published' && issued.has(exam.id) && !leftOut,
      // the enrollment the exam belongs to (an older session's after promotion)
      sessionName: enrollment.session?.name ?? null,
      classInfo: { className: cls?.name ?? null, sectionName: section?.name ?? null, current: enrollment.status === 'active' },
    });
  }
  return out;
};

// The student's own DMC (only once the result is published).
const myResult = async (userId, examId) => {
  // the enrollment the exam belongs to (the current one, or an older session's after promotion)
  const { enrollments } = await myEnrollments(userId, 50);
  let exam = null;
  let enrollment = null;
  for (const e of enrollments) {
    exam = await Exam.findOne({ where: { id: examId, campus_id: e.campus_id, session_id: e.session_id } });
    if (exam) { enrollment = e; break; }
  }
  if (!exam) throw new ApiError(404, 'Exam not found');
  if (exam.status !== 'published') throw new ApiError(409, 'The result of this exam is not published yet');
  const sig = require('../../signatures/services/signatures.service');
  if (!(await sig.issuedExamIds([exam.id], enrollment.class_group_id)).has(exam.id)) throw new ApiError(409, 'The DMCs of your class are not issued yet');
  if ((await exclusionsOf(exam.id)).isOut(enrollment)) throw new ApiError(404, 'You did not sit this exam');
  const data = await classResults(exam, enrollment.class_group_id);
  if (!data.rows.some((r) => r.enrollmentId === enrollment.id)) throw new ApiError(404, 'You have no result in this exam');
  const sheet = await sessionCards(exam, enrollment.class_group_id, data);
  const row = overallRemarks(data.rows, sheet).find((r) => r.enrollmentId === enrollment.id);
  const sectionRows = data.rows.filter((r) => r.sectionId === row.sectionId);
  // the signatures (steps 52–54): their section's form master + the Controller, their own check number
  const st = await sig.dmcSigning(exam.campus_id, exam.id, enrollment.class_group_id, null);
  const signing = sig.printSigning(st, row.sectionId, [enrollment.id]);
  return {
    signing,
    papers: data.papers,
    card: sheet.cards[row.enrollmentId] ?? null,
    policy: sheet.policy,
    declaredOn: sheet.declaredOn,
    exam: examDto(exam),
    classInfo: { ...data.classInfo, sectionName: row.sectionName },
    row,
    classSize: data.rows.length,
    sectionSize: sectionRows.length,
  };
};

// Student → My exams → Progress (step 38): their own progress over the session's PUBLISHED exams,
// their class tests / quizzes (with their marks) and their exam fines.
const myProgress = async (userId) => {
  const { enrollment } = await getMyActiveEnrollment(userId);
  const { studentProgress } = require('./progress.service');
  const { testsOfEnrollment } = require('./classTests.service');
  const { finesOfEnrollment } = require('./examFines.service');
  const [progress, classTests, fines] = await Promise.all([
    studentProgress(enrollment, { publishedOnly: true, issuedOnly: true }),
    testsOfEnrollment(enrollment),
    finesOfEnrollment(enrollment.id),
  ]);
  return { ...progress, classTests, fines };
};

module.exports = { listMyExams, myResult, myProgress };
