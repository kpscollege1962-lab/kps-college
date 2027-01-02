const { Op } = require('sequelize');
const {
  StudentRequest, Student, Campus, ClassGroup, Section, User, CardIssue, CardIssueItem,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const { saveBuffer, extOf } = require('../../../utils/localFiles');
const { localToday } = require('../../rota/utils/localDate');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');
const { REQUEST_TYPES, DOCUMENT_TYPES, OFFICE_STATUSES } = require('../utils/requestTypes');

// Students' requests to the school office: leave, complaints, documents. The student side is
// identity based (req.user.id → their own active enrollment); the office side is campus based.

const FOLDER = 'student-requests';
const OK_FILES = ['jpg', 'png', 'webp', 'pdf'];
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username : null);

const requestDto = (r) => ({
  id: r.id,
  type: r.type,
  documentType: r.document_type,
  documentLabel: r.document_type ? DOCUMENT_TYPES[r.document_type] ?? r.document_type : null,
  subject: r.subject,
  details: r.details,
  fromDate: r.from_date,
  toDate: r.to_date,
  attachment: r.attachment_url ? { url: r.attachment_url, name: r.attachment_name } : null,
  status: r.status,
  reply: r.reply,
  handledBy: userName(r.handler),
  handledAt: r.handled_at,
  createdAt: r.createdAt,
  campusId: r.campus_id,
  campusName: r.campus?.name ?? null,
  classGroupId: r.class_group_id,
  className: r.classGroup?.name ?? null,
  sectionId: r.section_id,
  sectionName: r.section?.name ?? null,
  student: r.student ? { id: r.student.id, name: r.student.full_name, grNo: r.student.gr_no, fatherName: r.student.father_name } : null,
});

const INCLUDE = [
  { model: Student, as: 'student', attributes: ['id', 'full_name', 'gr_no', 'father_name', 'gender'] },
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
  { model: Section, as: 'section', attributes: ['id', 'name'] },
  { model: User, as: 'handler', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

// A duplicate SLC is given only to a student who was issued a school leaving certificate before
// (Cards & certificates: a certificate whose title says "leaving" or "SLC", not withdrawn).
const hadLeavingCertificate = async (studentId) => Boolean(await CardIssueItem.findOne({
  where: { student_id: studentId, status: 'issued' },
  include: [{
    model: CardIssue, as: 'issue', required: true, attributes: ['id'],
    where: { kind: 'certificate', status: 'issued', [Op.or]: [{ title: { [Op.like]: '%leaving%' } }, { title: { [Op.like]: '%SLC%' } }] },
  }],
}));

// ── Student ──────────────────────────────────────────────────────────────────────
const myRequests = async (userId) => {
  const { student } = await getMyActiveEnrollment(userId);
  const rows = await StudentRequest.findAll({ where: { student_id: student.id }, include: INCLUDE, order: [['id', 'DESC']], limit: 200 });
  return {
    requests: rows.map(requestDto),
    documentTypes: Object.entries(DOCUMENT_TYPES).map(([value, label]) => ({ value, label })),
    canAskDuplicateSlc: await hadLeavingCertificate(student.id),
  };
};

const createMyRequest = async (userId, data, file) => {
  const { student, enrollment } = await getMyActiveEnrollment(userId);
  const type = data.type;
  if (!REQUEST_TYPES.includes(type)) throw new ApiError(422, 'Choose leave, complaint or document');
  const details = data.details ? String(data.details).trim().slice(0, 5000) || null : null;
  let subject = String(data.subject ?? '').trim().slice(0, 200);
  const row = {
    student_id: student.id, enrollment_id: enrollment.id, campus_id: enrollment.campus_id,
    class_group_id: enrollment.class_group_id, section_id: enrollment.section_id, type, details, status: 'pending',
  };
  if (type === 'leave') {
    const from = data.fromDate;
    const to = data.toDate || from;
    if (!from) throw new ApiError(422, 'Choose the first day of the leave');
    if (to < from) throw new ApiError(422, 'The last day cannot be before the first day');
    if (!details) throw new ApiError(422, 'Write the reason for the leave');
    const overlap = await StudentRequest.findOne({
      where: { student_id: student.id, type: 'leave', status: { [Op.in]: ['pending', 'approved'] }, from_date: { [Op.lte]: to }, to_date: { [Op.gte]: from } },
    });
    if (overlap) throw new ApiError(409, 'You already applied for leave on some of these days');
    row.from_date = from;
    row.to_date = to;
    subject = subject || (from === to ? `Leave on ${from}` : `Leave from ${from} to ${to}`);
  } else if (type === 'document') {
    const doc = data.documentType;
    if (!DOCUMENT_TYPES[doc]) throw new ApiError(422, 'Choose the document');
    if (doc === 'duplicate_slc' && !(await hadLeavingCertificate(student.id))) {
      throw new ApiError(422, 'A duplicate SLC can be asked for only after the school leaving certificate was issued once');
    }
    if (doc === 'other' && !subject) throw new ApiError(422, 'Write which document you need');
    const open = await StudentRequest.findOne({ where: { student_id: student.id, type: 'document', document_type: doc, status: { [Op.in]: ['pending', 'in_progress'] }, ...(doc === 'other' ? { subject } : {}) } });
    if (open) throw new ApiError(409, 'You already asked for this document: it is being handled');
    row.document_type = doc;
    subject = subject || DOCUMENT_TYPES[doc];
  } else {
    if (!subject) throw new ApiError(422, 'Write what the complaint is about');
    if (!details) throw new ApiError(422, 'Write the complaint');
  }
  row.subject = subject;
  if (file) {
    // the kind of file from its first bytes, before anything is saved
    if (!OK_FILES.includes(extOf(file.buffer, ''))) throw new ApiError(422, 'Attach a photo (JPG, PNG, WebP) or a PDF');
    const saved = saveBuffer(file.buffer, FOLDER, { originalName: file.originalname });
    row.attachment_url = saved.secure_url;
    row.attachment_public_id = saved.public_id;
    row.attachment_name = String(file.originalname ?? '').slice(0, 200) || null;
  }
  const created = await StudentRequest.create(row);
  return requestDto(await StudentRequest.findByPk(created.id, { include: INCLUDE }));
};

const cancelMyRequest = async (userId, id) => {
  const { student } = await getMyActiveEnrollment(userId);
  const r = await StudentRequest.findOne({ where: { id, student_id: student.id } });
  if (!r) throw new ApiError(404, 'Request not found');
  if (r.status !== 'pending') throw new ApiError(409, 'The office has already answered this request: it cannot be cancelled');
  await r.update({ status: 'cancelled' });
  return requestDto(await StudentRequest.findByPk(r.id, { include: INCLUDE }));
};

// ── Office ───────────────────────────────────────────────────────────────────────
const listRequests = async ({ campusId, type, status, classGroupId, sectionId, q }) => {
  const where = { campus_id: campusId };
  if (type) where.type = type;
  if (status === 'open') where.status = { [Op.in]: ['pending', 'in_progress'] };
  else if (status) where.status = status;
  if (classGroupId) where.class_group_id = classGroupId;
  if (sectionId) where.section_id = sectionId;
  const include = INCLUDE.map((i) => (i.as === 'student' && q ? {
    ...i, required: true,
    where: { [Op.or]: [{ full_name: { [Op.like]: `%${q}%` } }, { gr_no: { [Op.like]: `%${q}%` } }] },
  } : i));
  const rows = await StudentRequest.findAll({ where, include, order: [['id', 'DESC']], limit: 500 });
  const counts = await StudentRequest.findAll({
    where: { campus_id: campusId, status: { [Op.in]: ['pending', 'in_progress'] } },
    attributes: ['type', [StudentRequest.sequelize.fn('COUNT', StudentRequest.sequelize.col('id')), 'n']],
    group: ['type'], raw: true,
  });
  return { requests: rows.map(requestDto), open: Object.fromEntries(counts.map((c) => [c.type, Number(c.n)])) };
};

const answerRequest = async ({ campusId, id, status, reply, userId }) => {
  const r = await StudentRequest.findOne({ where: { id, campus_id: campusId } });
  if (!r) throw new ApiError(404, 'Request not found');
  if (r.status === 'cancelled') throw new ApiError(409, 'The student cancelled this request');
  const allowed = OFFICE_STATUSES[r.type];
  if (status && !allowed.includes(status)) throw new ApiError(422, `A ${r.type} request can be: ${allowed.join(', ')}`);
  const next = status ?? r.status;
  const text = reply !== undefined ? (String(reply ?? '').trim().slice(0, 5000) || null) : r.reply;
  if (next === 'rejected' && !text) throw new ApiError(422, 'Write the reason in the reply');
  await r.update({ status: next, reply: text, handled_by: userId, handled_at: new Date() });
  tell('requestAnswered', r.id);
  return requestDto(await StudentRequest.findByPk(r.id, { include: INCLUDE }));
};

// Approved leave of a section's students on a date (for the attendance register): { studentId: request }
const approvedLeavesOn = async (sectionId, date) => {
  const rows = await StudentRequest.findAll({
    where: { section_id: sectionId, type: 'leave', status: 'approved', from_date: { [Op.lte]: date }, to_date: { [Op.gte]: date } },
    attributes: ['id', 'student_id', 'from_date', 'to_date', 'details'],
  });
  return Object.fromEntries(rows.map((r) => [r.student_id, { requestId: r.id, from: r.from_date, to: r.to_date, reason: r.details }]));
};

// student counts for the Home dashboard
const myRequestSummary = async (userId) => {
  const { student } = await getMyActiveEnrollment(userId);
  const rows = await StudentRequest.findAll({ where: { student_id: student.id, status: { [Op.in]: ['pending', 'in_progress'] } }, attributes: ['id'] });
  return { open: rows.length, today: localToday() };
};

module.exports = {
  myRequests, createMyRequest, cancelMyRequest, listRequests, answerRequest, approvedLeavesOn, myRequestSummary, hadLeavingCertificate,
};
