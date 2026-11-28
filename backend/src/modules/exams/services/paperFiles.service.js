const { ExamPaper, ExamPaperFile, Subject, ClassGroup, User } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { uploadBufferToCloudinary, deleteFromCloudinary } = require('../../../utils/cloudinaryUpload');
const { subjectTeachers, teaches, findExam } = require('../utils/examRules');
const { localToday } = require('../../rota/utils/localDate');

const FOLDER = 'exams/papers';
const day = (d) => (d ? String(d).slice(0, 10) : null);
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : null);

const fileDto = (f, paper) => ({
  id: f.id,
  paperId: f.exam_paper_id,
  kind: f.kind,
  fileUrl: f.file_url,
  fileName: f.file_name,
  note: f.note,
  status: f.status,
  sharedWithStudents: f.shared_with_students,
  uploadedBy: userName(f.uploadedByUser),
  uploadedById: f.uploaded_by,
  createdAt: f.createdAt,
  classGroupId: paper?.class_group_id,
  className: paper?.classGroup?.name,
  subject: paper?.subject?.name,
  paperDate: day(paper?.paper_date),
});

// The exam's papers this actor may work with: all (exam office / readers) or the ones they teach.
const visiblePapers = async (exam, actor) => {
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id },
    include: [
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
    ],
    order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], ['paper_date', 'ASC'], ['id', 'ASC']],
  });
  if (actor.readFiles) return papers;
  const map = await subjectTeachers(exam.campus_id, exam.session_id);
  return papers.filter((p) => teaches(map, actor.staffId, p.class_group_id, p.subject_id));
};

// Every paper (or the teacher's own) with its files, for the Papers screen.
const listPaperFiles = async (campusId, examId, actor, { kind } = {}) => {
  const exam = await findExam(campusId, examId);
  const papers = await visiblePapers(exam, actor);
  const files = papers.length ? await ExamPaperFile.findAll({
    where: { exam_paper_id: papers.map((p) => p.id), ...(kind ? { kind } : {}) },
    include: [{ model: User, as: 'uploadedByUser', attributes: ['id', 'first_name', 'last_name', 'gender'] }],
    order: [['createdAt', 'DESC']],
  }) : [];
  return {
    canManage: actor.manageFiles,
    papers: papers.map((p) => ({
      id: p.id,
      classGroupId: p.class_group_id,
      className: p.classGroup?.name,
      level: p.classGroup?.level,
      subjectId: p.subject_id,
      subject: p.subject?.name,
      date: day(p.paper_date),
      files: files.filter((f) => f.exam_paper_id === p.id).map((f) => fileDto(f, p)),
    })),
  };
};

const uploadPaperFile = async (campusId, examId, paperId, actor, { kind, note }, file) => {
  if (!file) throw new ApiError(422, 'Choose a file (PDF, Word or a photo)');
  const exam = await findExam(campusId, examId);
  const paper = await ExamPaper.findOne({ where: { id: paperId, exam_id: exam.id } });
  if (!paper) throw new ApiError(404, 'Paper not found in this exam');
  if (!actor.manageFiles) {
    const map = await subjectTeachers(campusId, exam.session_id);
    if (!teaches(map, actor.staffId, paper.class_group_id, paper.subject_id)) {
      throw new ApiError(403, 'Only a teacher of this subject in this class (or the exam office) can upload its papers');
    }
  }
  let up;
  try {
    up = await uploadBufferToCloudinary(file.buffer, FOLDER);
  } catch (err) {
    console.error('[exams] paper upload failed:', err?.message ?? err);
    throw new ApiError(502, 'The file could not be uploaded right now. Please try again.');
  }
  const row = await ExamPaperFile.create({
    exam_paper_id: paper.id,
    kind,
    file_url: up.secure_url,
    file_public_id: up.public_id,
    file_name: file.originalname,
    note: note?.trim() || null,
    status: actor.manageFiles ? 'approved' : 'submitted',
    approved_by: actor.manageFiles ? actor.userId : null,
    uploaded_by: actor.userId,
  });
  return { id: row.id };
};

// Exam office: approve a question paper; share a file with the class's students. Question papers
// and answer keys can be shared only once the paper has been written (its date has passed).
const updatePaperFile = async (campusId, examId, fileId, actor, { approve, sharedWithStudents }) => {
  const exam = await findExam(campusId, examId);
  const f = await ExamPaperFile.findOne({ where: { id: fileId }, include: [{ model: ExamPaper, as: 'paper', where: { exam_id: exam.id } }] });
  if (!f) throw new ApiError(404, 'File not found');
  const patch = {};
  if (approve !== undefined) {
    patch.status = approve ? 'approved' : 'submitted';
    patch.approved_by = approve ? actor.userId : null;
  }
  if (sharedWithStudents !== undefined) {
    if (sharedWithStudents && f.kind !== 'model') {
      const date = day(f.paper.paper_date);
      if (!date || date >= localToday()) throw new ApiError(422, 'A question paper or answer key can be shared only after the paper has been written');
    }
    patch.shared_with_students = sharedWithStudents;
  }
  await f.update(patch);
  return { id: f.id };
};

// The uploader (while not approved) or the exam office.
const deletePaperFile = async (campusId, examId, fileId, actor) => {
  const exam = await findExam(campusId, examId);
  const f = await ExamPaperFile.findOne({ where: { id: fileId }, include: [{ model: ExamPaper, as: 'paper', where: { exam_id: exam.id } }] });
  if (!f) throw new ApiError(404, 'File not found');
  if (!actor.manageFiles) {
    if (f.uploaded_by !== actor.userId) throw new ApiError(403, 'You can delete only files you uploaded');
    if (f.status === 'approved') throw new ApiError(409, 'This file is approved by the exam office: ask them to remove it');
  }
  const publicId = f.file_public_id;
  await f.destroy();
  await deleteFromCloudinary(publicId);
};

module.exports = { listPaperFiles, uploadPaperFile, updatePaperFile, deletePaperFile, fileDto };
