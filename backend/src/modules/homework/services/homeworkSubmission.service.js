const { Homework, HomeworkSubmission, Enrollment, Student, Staff, Subject } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { isLate } = require('./studentHomework.service');

const day = (d) => String(d).slice(0, 10);

// A teacher reviews only the homework they posted; admins (manage all) may see any.
const findReviewableHomework = async (homeworkId, campusId, { staffId, isAdmin }) => {
  const homework = await Homework.findOne({
    where: { id: homeworkId, campus_id: campusId },
    include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }],
  });
  if (!homework) throw new ApiError(404, 'Homework not found');
  if (!isAdmin && homework.staff_id !== staffId) {
    throw new ApiError(403, 'You can only check hand-ins for homework you posted');
  }
  return homework;
};

// ── The class roster for one homework, each student with their hand-in (or none) ───────────
const listSubmissionsForHomework = async (homeworkId, campusId, actor) => {
  const homework = await findReviewableHomework(homeworkId, campusId, actor);

  const [enrollments, submissions] = await Promise.all([
    Enrollment.findAll({
      where: {
        campus_id: campusId, session_id: homework.session_id,
        class_group_id: homework.class_group_id, section_id: homework.section_id, status: 'active',
      },
      include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] }],
      order: [['class_no', 'ASC']],
    }),
    HomeworkSubmission.findAll({
      where: { homework_id: homework.id },
      include: [
        { model: Enrollment, as: 'enrollment', include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'gender'] }] },
        { model: Staff, as: 'reviewedByStaff', attributes: ['id', 'full_name', 'gender'] },
      ],
    }),
  ]);

  const byEnrollment = new Map(submissions.map((s) => [s.enrollment_id, s]));
  const row = (enrollment, s) => ({
    enrollmentId: enrollment.id,
    classNo: enrollment.class_no,
    student: enrollment.student ? { id: enrollment.student.id, fullName: enrollment.student.full_name, grNo: enrollment.student.gr_no } : null,
    submission: s ? {
      id: s.id,
      fileUrl: s.file_url,
      fileName: s.file_original_name,
      submittedAt: s.submitted_at,
      late: isLate(s.submitted_at, homework.due_date),
      status: s.status,
      reviewedAt: s.reviewed_at,
      reviewedBy: s.reviewedByStaff?.full_name ?? null,
    } : null,
  });
  const students = enrollments.map((e) => row(e, byEnrollment.get(e.id)));
  // Hand-ins from students who have since left the class still show, at the end.
  const listed = new Set(enrollments.map((e) => e.id));
  for (const s of submissions) if (!listed.has(s.enrollment_id) && s.enrollment) students.push(row(s.enrollment, s));

  const handedIn = students.filter((r) => r.submission);
  return {
    homework: {
      id: homework.id,
      type: homework.type,
      subject: homework.subject?.name ?? null,
      description: homework.description,
      assignedDate: day(homework.assigned_date),
      dueDate: day(homework.due_date),
    },
    totals: {
      students: enrollments.length,
      submitted: handedIn.length,
      checked: handedIn.filter((r) => r.submission.status === 'done').length,
      late: handedIn.filter((r) => r.submission.late).length,
    },
    students,
  };
};

// Hand-in counts for many homework rows at once (the teacher's assignment boxes).
const submissionCounts = async (homeworkIds) => {
  if (!homeworkIds.length) return new Map();
  const rows = await HomeworkSubmission.findAll({
    where: { homework_id: homeworkIds },
    attributes: ['homework_id', 'status'],
    raw: true,
  });
  const out = new Map();
  for (const r of rows) {
    const c = out.get(r.homework_id) ?? { submitted: 0, checked: 0 };
    c.submitted += 1;
    if (r.status === 'done') c.checked += 1;
    out.set(r.homework_id, c);
  }
  return out;
};

// ── Teacher marks a hand-in checked (done = true) or takes the tick back (done = false) ─────
const markSubmissionDone = async (submissionId, campusId, actor, done = true) => {
  const submission = await HomeworkSubmission.findOne({ where: { id: submissionId } });
  if (!submission) throw new ApiError(404, 'Submission not found');
  await findReviewableHomework(submission.homework_id, campusId, actor);

  await submission.update(done
    ? { status: 'done', reviewed_by: actor.staffId ?? null, reviewed_at: new Date() }
    : { status: 'submitted', reviewed_by: null, reviewed_at: null });
  return submission;
};

module.exports = { listSubmissionsForHomework, submissionCounts, markSubmissionDone };
