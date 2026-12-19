const { Exam, ExamPaper, ExamPaperFile, ExamCandidate, Subject, Campus, ClassGroup, Section } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');
const { num, passMarksOf } = require('../utils/examRules');
const { examDto } = require('./exams.service');
const { classResults, sessionCards } = require('./results.service');
const { approvedSyllabiForClass } = require('./courseContent.service');

const day = (d) => (d ? String(d).slice(0, 10) : null);
const time = (t) => (t ? String(t).slice(0, 5) : null);
const VISIBLE = ['scheduled', 'marking', 'published'];

// Student → My exams: the exams of their class (once the date sheet is out) with the date sheet,
// roll number, model papers shared with them and, when published, their result.
const listMyExams = async (userId) => {
  const { student, enrollment, activeSession } = await getMyActiveEnrollment(userId);
  const exams = await Exam.findAll({
    where: { campus_id: enrollment.campus_id, session_id: activeSession.id, status: VISIBLE },
    order: [['start_date', 'DESC'], ['id', 'DESC']],
  });
  const [cls, section, campus] = await Promise.all([
    ClassGroup.findByPk(enrollment.class_group_id, { attributes: ['id', 'name'] }),
    Section.findByPk(enrollment.section_id, { attributes: ['id', 'name'] }),
    Campus.findByPk(enrollment.campus_id, { attributes: ['id', 'name'] }),
  ]);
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
    const candidate = await ExamCandidate.findOne({ where: { exam_id: exam.id, enrollment_id: enrollment.id } });
    const syllabi = await approvedSyllabiForClass(exam, enrollment.class_group_id);
    out.push({
      ...examDto(exam),
      rollNo: candidate?.roll_no ?? null,
      papers: papers.map((p) => ({
        id: p.id,
        subject: p.subject?.name,
        date: day(p.paper_date),
        startTime: time(p.start_time),
        durationMinutes: p.duration_minutes,
        totalMarks: num(p.total_marks),
        passMarks: passMarksOf(p, exam),
        note: p.note,
        files: (p.files ?? []).map((f) => ({ id: f.id, kind: f.kind, fileUrl: f.file_url, fileName: f.file_name, note: f.note })),
        // course articulation: what the paper covers (approved by the exam office)
        syllabus: syllabi.get(p.id) ?? null,
      })),
      resultPublished: exam.status === 'published',
    });
  }
  return {
    student: { fullName: student.full_name, fatherName: student.father_name, grNo: student.gr_no, dateOfBirth: day(student.date_of_birth), photoUrl: student.photo_url ?? null },
    classInfo: { classGroupId: cls?.id, className: cls?.name, sectionId: section?.id, sectionName: section?.name, classNo: enrollment.class_no },
    campus: { id: campus?.id, name: campus?.name },
    exams: out,
  };
};

// The student's own DMC (only once the result is published).
const myResult = async (userId, examId) => {
  const { enrollment, activeSession } = await getMyActiveEnrollment(userId);
  const exam = await Exam.findOne({ where: { id: examId, campus_id: enrollment.campus_id, session_id: activeSession.id } });
  if (!exam) throw new ApiError(404, 'Exam not found');
  if (exam.status !== 'published') throw new ApiError(409, 'The result of this exam is not published yet');
  const data = await classResults(exam, enrollment.class_group_id);
  const row = data.rows.find((r) => r.enrollmentId === enrollment.id);
  if (!row) throw new ApiError(404, 'You have no result in this exam');
  const sectionRows = data.rows.filter((r) => r.sectionId === row.sectionId);
  const sheet = await sessionCards(exam, enrollment.class_group_id, data);
  return {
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

module.exports = { listMyExams, myResult };
