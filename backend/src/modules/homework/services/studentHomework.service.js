const { Op } = require('sequelize');
const { Homework, HomeworkSubmission, Subject, Staff } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { uploadBufferToCloudinary, deleteFromCloudinary } = require('../../../utils/cloudinaryUpload');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');
const { localToday } = require('../../rota/utils/localDate');
const { HAND_IN_TYPES } = require('../utils/homeworkTypes');

// Student side of assignments. Identity is the access control: the student, class and section
// always come from req.user.id (the active enrollment), never from the client.

const CLOUDINARY_FOLDER = 'homework/submissions';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const day = (d) => (d instanceof Date ? localToday(d) : String(d).slice(0, 10));
const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return localToday(new Date(y, m - 1, d + n));
};

// Handed in after the due date (any time on the due day itself is on time).
const isLate = (submittedAt, dueDate) => Boolean(submittedAt) && day(submittedAt) > day(dueDate);

const submissionDto = (s, dueDate) => (s ? {
  id: s.id,
  fileUrl: s.file_url,
  fileName: s.file_original_name,
  submittedAt: s.submitted_at,
  late: isLate(s.submitted_at, dueDate),
  status: s.status, // submitted | done (checked by the teacher)
  reviewedAt: s.reviewed_at,
  reviewedBy: s.reviewedByStaff?.full_name ?? null,
} : null);

// Where a homework item stands for the student, today.
const stateFor = (hw, submission, today) => {
  if (!HAND_IN_TYPES.includes(hw.type)) return 'classwork';
  if (submission?.status === 'done') return 'checked';
  if (submission) return 'submitted';
  return day(hw.due_date) < today ? 'overdue' : 'todo';
};

const itemDto = (hw, submission, today) => ({
  id: hw.id,
  type: hw.type,
  subject: hw.subject ? { id: hw.subject.id, name: hw.subject.name } : null,
  teacher: hw.postedBy?.full_name ?? null,
  description: hw.description,
  assignedDate: day(hw.assigned_date),
  dueDate: day(hw.due_date),
  attachment: hw.attachment_url ? { url: hw.attachment_url, name: hw.attachment_original_name } : null,
  canSubmit: HAND_IN_TYPES.includes(hw.type) && submission?.status !== 'done',
  state: stateFor(hw, submission, today),
  submission: submissionDto(submission, hw.due_date),
});

const loadContext = async (userId) => {
  const { student, enrollment, activeSession } = await getMyActiveEnrollment(userId);
  return { student, enrollment, sessionId: activeSession.id };
};

const classWhere = (enrollment, sessionId) => ({
  campus_id: enrollment.campus_id,
  session_id: sessionId,
  class_group_id: enrollment.class_group_id,
  section_id: enrollment.section_id,
});

const INCLUDE = [
  { model: Subject, as: 'subject', attributes: ['id', 'name'] },
  { model: Staff, as: 'postedBy', attributes: ['id', 'full_name', 'gender'] },
];

const mySubmissions = async (enrollmentId, homeworkIds) => {
  if (!homeworkIds.length) return new Map();
  const rows = await HomeworkSubmission.findAll({
    where: { enrollment_id: enrollmentId, homework_id: { [Op.in]: homeworkIds } },
    include: [{ model: Staff, as: 'reviewedByStaff', attributes: ['id', 'full_name', 'gender'] }],
  });
  return new Map(rows.map((s) => [s.homework_id, s]));
};

// The student's classwork and homework.
//   view 'all'  : everything ASSIGNED in [from, to] (inclusive; default the last 7 days)
//   view 'todo' : homework not handed in yet, due today or later, plus the overdue ones of the
//                 last 30 days, soonest due first (no date filter)
const listMyHomework = async (userId, { view = 'all', from, to, subjectId } = {}) => {
  const { enrollment, sessionId } = await loadContext(userId);
  const today = localToday();
  const where = classWhere(enrollment, sessionId);
  if (subjectId) where.subject_id = subjectId;

  let range = null;
  if (view === 'todo') {
    where.type = { [Op.in]: HAND_IN_TYPES };
    where.due_date = { [Op.gte]: addDays(today, -30) };
  } else {
    const end = to && ISO.test(to) ? to : today;
    const start = from && ISO.test(from) ? from : addDays(end, -6);
    if (start > end) throw new ApiError(422, 'From date must be on or before the To date');
    where.assigned_date = { [Op.gte]: start, [Op.lte]: end };
    range = { from: start, to: end };
  }

  const rows = await Homework.findAll({
    where,
    include: INCLUDE,
    order: view === 'todo'
      ? [['due_date', 'ASC'], ['assigned_date', 'ASC'], ['id', 'ASC']]
      : [['assigned_date', 'DESC'], ['subject_id', 'ASC'], ['type', 'ASC'], ['id', 'ASC']],
    limit: 500,
  });
  const subs = await mySubmissions(enrollment.id, rows.map((r) => r.id));
  let items = rows.map((hw) => itemDto(hw, subs.get(hw.id), today));
  if (view === 'todo') items = items.filter((i) => i.state === 'todo' || i.state === 'overdue');

  // Subjects that have any work this session (for the filter), and the counts for the chips.
  const subjects = await Homework.findAll({
    where: classWhere(enrollment, sessionId),
    attributes: ['subject_id'],
    include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }],
    group: ['subject_id', 'subject.id', 'subject.name'],
  });

  return {
    view,
    range,
    today,
    items,
    summary: await mySummary(enrollment, sessionId, today),
    subjects: subjects.map((s) => s.subject).filter(Boolean)
      .map((s) => ({ id: s.id, name: s.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
};

// Counts for the header chips and the Home card: to do (due today or later, not handed in),
// due today, overdue (last 30 days), handed in and waiting, checked.
const mySummary = async (enrollment, sessionId, today) => {
  const hws = await Homework.findAll({
    where: { ...classWhere(enrollment, sessionId), type: { [Op.in]: HAND_IN_TYPES }, due_date: { [Op.gte]: addDays(today, -30) } },
    attributes: ['id', 'type', 'due_date'],
  });
  const subs = await mySubmissions(enrollment.id, hws.map((h) => h.id));
  const out = { todo: 0, dueToday: 0, overdue: 0, submitted: 0, checked: 0 };
  for (const hw of hws) {
    const state = stateFor(hw, subs.get(hw.id), today);
    out[state] += 1;
    if (state === 'todo' && day(hw.due_date) === today) out.dueToday += 1;
  }
  return out;
};

const myHomeworkSummary = async (userId) => {
  const { enrollment, sessionId } = await loadContext(userId);
  return mySummary(enrollment, sessionId, localToday());
};

// One homework of the student's OWN class and section (deleted ones are skipped by the model).
const findMyHomework = async (enrollment, sessionId, homeworkId) => {
  const hw = await Homework.findOne({ where: { id: homeworkId, ...classWhere(enrollment, sessionId) }, include: INCLUDE });
  if (!hw) throw new ApiError(404, 'Homework not found for your class');
  return hw;
};

// Hand in (or replace) the student's work for one homework. Allowed after the due date too
// (shown as late); not once the teacher has checked it. Classwork is done in class: no upload.
const submitMyHomework = async (userId, homeworkId, file) => {
  if (!file) throw new ApiError(422, 'Choose a file (photo, PDF or Word) to hand in');
  const { enrollment, sessionId } = await loadContext(userId);
  const hw = await findMyHomework(enrollment, sessionId, homeworkId);
  if (!HAND_IN_TYPES.includes(hw.type)) throw new ApiError(422, 'Classwork is done in class: there is nothing to hand in');

  const existing = await HomeworkSubmission.findOne({ where: { homework_id: hw.id, enrollment_id: enrollment.id } });
  if (existing?.status === 'done') {
    throw new ApiError(409, 'Your teacher has already checked this homework: it cannot be changed');
  }

  let uploaded;
  try {
    uploaded = await uploadBufferToCloudinary(file.buffer, CLOUDINARY_FOLDER);
  } catch (err) {
    console.error('[homework] hand-in upload failed:', err?.message ?? err);
    throw new ApiError(502, 'Your file could not be uploaded right now. Please try again.');
  }
  const values = {
    file_url: uploaded.secure_url,
    file_public_id: uploaded.public_id,
    file_original_name: file.originalname,
    submitted_at: new Date(),
    status: 'submitted',
  };
  let submission;
  if (existing) {
    const oldPublicId = existing.file_public_id;
    submission = await existing.update(values);
    await deleteFromCloudinary(oldPublicId);
  } else {
    submission = await HomeworkSubmission.create({ ...values, homework_id: hw.id, enrollment_id: enrollment.id });
  }
  return itemDto(hw, submission, localToday());
};

// Take back a hand-in before the teacher has checked it (the file is removed).
const withdrawMySubmission = async (userId, homeworkId) => {
  const { enrollment, sessionId } = await loadContext(userId);
  const hw = await findMyHomework(enrollment, sessionId, homeworkId);
  const existing = await HomeworkSubmission.findOne({ where: { homework_id: hw.id, enrollment_id: enrollment.id } });
  if (!existing) throw new ApiError(404, 'You have not handed in this homework');
  if (existing.status === 'done') {
    throw new ApiError(409, 'Your teacher has already checked this homework: it cannot be taken back');
  }
  const publicId = existing.file_public_id;
  await existing.destroy();
  await deleteFromCloudinary(publicId);
  return itemDto(hw, null, localToday());
};

module.exports = {
  listMyHomework, myHomeworkSummary, submitMyHomework, withdrawMySubmission, isLate,
};
