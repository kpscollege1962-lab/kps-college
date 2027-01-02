const { Op } = require('sequelize');
const {
  sequelize, CourseChapter, ExamSyllabus, QuestionBankItem, ExamQuestionPaper, ExamPaper,
  ClassGroup, Subject, User, ExamPaperMaker, ExamPaperCopy,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { uploadBufferToCloudinary, deleteFromCloudinary } = require('../../../utils/cloudinaryUpload');
const { num, round2, subjectTeachers, subjectTeachersNow, findExam } = require('../utils/examRules');
const {
  copiesOf, setAnswerOnPaper, copiesView, makeCopies, reprintCopies, removeUnusedCopies,
} = require('./paperCopies.service');

// Course articulation (chapters + exam syllabus), the question bank and question papers built in
// the system. The exam office (read / manage ExamContent) works on every subject; a teacher
// (write ExamContent) only on the subjects + class levels they teach in the timetable.

const IMAGE_FOLDER = 'exams/questions';
const TYPES = ['mcq', 'true_false', 'fill_blank', 'matching', 'short', 'long'];
// Section A of a paper: the objective questions (answer marked / matched, no writing)
const OBJECTIVE = ['mcq', 'true_false', 'fill_blank', 'matching'];
const SECTION_TYPES = [...TYPES, 'objective'];
const typeWhere = (type) => (type === 'objective' ? OBJECTIVE : type);
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : null);

// ── Scope ────────────────────────────────────────────────────────────────────

// { all: bool, keys: Set(`${subjectId}-${level}`) } for the actor at the campus (active session).
const scopeOf = async (campusId, actor, sessionId = null) => {
  if (actor.readContent) return { all: true, keys: null };
  if (!actor.staffId) return { all: false, keys: new Set() };
  // a chosen session (an exam's) or every session taught now (two may be active together)
  const now = sessionId ? null : await subjectTeachersNow(campusId);
  const sids = sessionId ? [sessionId] : now.sessionIds;
  if (!sids.length) return { all: false, keys: new Set() };
  const [teachers, classes] = await Promise.all([
    now ? now.map : subjectTeachers(campusId, sessionId),
    ClassGroup.findAll({ where: { campus_id: campusId, session_id: sids }, attributes: ['id', 'level'], raw: true }),
  ]);
  const levelOf = new Map(classes.map((c) => [c.id, c.level]));
  const keys = new Set();
  for (const [key, staff] of teachers) {
    if (!staff.some((s) => s.id === actor.staffId)) continue;
    const [cg, , subj] = key.split('-').map(Number);
    if (levelOf.has(cg)) keys.add(`${subj}-${levelOf.get(cg)}`);
  }
  return { all: false, keys };
};

const assertScope = (scope, subjectId, level, write, actor) => {
  if (write && !actor.manageContent && !actor.writeContent) throw new ApiError(403, 'You cannot change exam content');
  if (scope.all && (!write || actor.manageContent)) return;
  if (!scope.keys?.has(`${subjectId}-${level}`)) {
    throw new ApiError(403, 'Only a teacher of this subject at this class level (or the exam office) can do this');
  }
};

// Subjects + class levels the actor can work on, with the class names (for the pickers).
const mySubjects = async (campusId, actor) => {
  const now = await subjectTeachersNow(campusId);
  if (!now.sessionIds.length) return { subjects: [] };
  const [teachers, classes, scope] = await Promise.all([
    now.map,
    ClassGroup.findAll({ where: { campus_id: campusId, session_id: now.sessionIds }, attributes: ['id', 'name', 'level'] }),
    scopeOf(campusId, actor),
  ]);
  const classOf = new Map(classes.map((c) => [c.id, c]));
  const out = new Map();
  for (const key of teachers.keys()) {
    const [cg, , subj] = key.split('-').map(Number);
    const cls = classOf.get(cg);
    if (!cls) continue;
    const k = `${subj}-${cls.level}`;
    if (!scope.all && !scope.keys.has(k)) continue;
    if (!out.has(k)) out.set(k, { subjectId: subj, level: cls.level, classNames: new Set() });
    out.get(k).classNames.add(cls.name);
  }
  const subjects = await Subject.findAll({ where: { id: [...new Set([...out.values()].map((v) => v.subjectId))] }, attributes: ['id', 'name'] });
  const nameOf = new Map(subjects.map((s) => [s.id, s.name]));
  return {
    canManage: actor.manageContent,
    subjects: [...out.values()]
      .map((v) => ({ subjectId: v.subjectId, subject: nameOf.get(v.subjectId) ?? '?', level: v.level, classNames: [...v.classNames].sort() }))
      .sort((a, b) => a.level - b.level || a.subject.localeCompare(b.subject)),
  };
};

// ── Chapters ─────────────────────────────────────────────────────────────────

const chapterDto = (c) => ({ id: c.id, subjectId: c.subject_id, level: c.class_level, number: c.number, title: c.title, topics: c.topics, isActive: c.is_active });

const listChapters = async (campusId, actor, { subjectId, level, includeInactive = false }) => {
  assertScope(await scopeOf(campusId, actor), subjectId, level, false, actor);
  const rows = await CourseChapter.findAll({
    where: { subject_id: subjectId, class_level: level, ...(includeInactive ? {} : { is_active: true }) },
    order: [['number', 'ASC'], ['id', 'ASC']],
  });
  const counts = rows.length ? await QuestionBankItem.findAll({
    where: { chapter_id: rows.map((r) => r.id), is_active: true },
    attributes: ['chapter_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
    group: ['chapter_id'],
    raw: true,
  }) : [];
  const countOf = new Map(counts.map((c) => [c.chapter_id, Number(c.n)]));
  return { chapters: rows.map((c) => ({ ...chapterDto(c), questions: countOf.get(c.id) ?? 0 })) };
};

// Adds chapters (one or many titles, e.g. pasted from the book's contents page).
const addChapters = async (campusId, actor, { subjectId, level, titles, topics }) => {
  assertScope(await scopeOf(campusId, actor), subjectId, level, true, actor);
  const clean = titles.map((t) => String(t).trim()).filter(Boolean);
  if (!clean.length) throw new ApiError(422, 'Enter at least one chapter title');
  const last = await CourseChapter.max('number', { where: { subject_id: subjectId, class_level: level } });
  let n = Number(last) || 0;
  await CourseChapter.bulkCreate(clean.map((title, i) => ({
    subject_id: subjectId, class_level: level, number: (n += 1), title: title.slice(0, 200),
    topics: clean.length === 1 && i === 0 ? topics?.trim() || null : null, created_by: actor.userId,
  })));
  return listChapters(campusId, actor, { subjectId, level });
};

const findChapter = async (chapterId) => {
  const c = await CourseChapter.findByPk(chapterId);
  if (!c) throw new ApiError(404, 'Chapter not found');
  return c;
};

const updateChapter = async (campusId, actor, chapterId, { number, title, topics, isActive }) => {
  const c = await findChapter(chapterId);
  assertScope(await scopeOf(campusId, actor), c.subject_id, c.class_level, true, actor);
  await c.update({
    ...(number !== undefined ? { number } : {}),
    ...(title !== undefined ? { title: title.trim() } : {}),
    ...(topics !== undefined ? { topics: topics?.trim() || null } : {}),
    ...(isActive !== undefined ? { is_active: isActive } : {}),
  });
  return chapterDto(c);
};

// Deleted when nothing uses it; otherwise switched off (kept for old syllabi and questions).
const deleteChapter = async (campusId, actor, chapterId) => {
  const c = await findChapter(chapterId);
  assertScope(await scopeOf(campusId, actor), c.subject_id, c.class_level, true, actor);
  const used = await QuestionBankItem.count({ where: { chapter_id: c.id } });
  const inSyllabus = await ExamSyllabus.count({ where: sequelize.where(sequelize.fn('JSON_CONTAINS', sequelize.col('chapter_ids'), String(c.id)), 1) });
  if (used || inSyllabus) {
    await c.update({ is_active: false });
    return { removed: false, switchedOff: true };
  }
  await c.destroy();
  return { removed: true };
};

// ── Course articulation (exam syllabus) ──────────────────────────────────────

const paperWithClass = async (exam, paperId) => {
  const paper = await ExamPaper.findOne({
    where: { id: paperId, exam_id: exam.id },
    include: [
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
    ],
  });
  if (!paper) throw new ApiError(404, 'Paper not found in this exam');
  return paper;
};

const syllabusDto = (s, chaptersById) => (s ? {
  id: s.id,
  status: s.status,
  chapterIds: s.chapter_ids ?? [],
  chapters: (s.chapter_ids ?? []).map((id) => chaptersById.get(id)).filter(Boolean).map(chapterDto),
  details: s.details,
  returnNote: s.return_note,
  submittedAt: s.submitted_at,
  approvedAt: s.approved_at,
} : null);

// Every paper of the exam the actor may see, with its syllabus.
const listSyllabi = async (campusId, examId, actor) => {
  const exam = await findExam(campusId, examId);
  const scope = await scopeOf(campusId, actor, exam.session_id);
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id },
    include: [
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: ExamSyllabus, as: 'syllabus', required: false },
    ],
    order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], ['paper_date', 'ASC'], ['id', 'ASC']],
  });
  const visible = papers.filter((p) => scope.all || scope.keys.has(`${p.subject_id}-${p.classGroup?.level}`));
  const chapterIds = [...new Set(visible.flatMap((p) => p.syllabus?.chapter_ids ?? []))];
  const chapters = chapterIds.length ? await CourseChapter.findAll({ where: { id: chapterIds } }) : [];
  const byId = new Map(chapters.map((c) => [c.id, c]));
  return {
    canManage: actor.manageContent,
    papers: visible.map((p) => ({
      paperId: p.id,
      classGroupId: p.class_group_id,
      className: p.classGroup?.name,
      level: p.classGroup?.level,
      subjectId: p.subject_id,
      subject: p.subject?.name,
      date: p.paper_date ? String(p.paper_date).slice(0, 10) : null,
      syllabus: syllabusDto(p.syllabus, byId),
    })),
  };
};

const saveSyllabus = async (campusId, examId, paperId, actor, { chapterIds = [], details, submit = false }) => {
  const exam = await findExam(campusId, examId);
  const paper = await paperWithClass(exam, paperId);
  assertScope(await scopeOf(campusId, actor, exam.session_id), paper.subject_id, paper.classGroup.level, true, actor);
  const [row] = await ExamSyllabus.findOrCreate({ where: { exam_paper_id: paper.id }, defaults: { status: 'draft' } });
  if (row.status === 'approved' && !actor.manageContent) throw new ApiError(409, 'The exam office has approved this syllabus: ask them to change it');
  if (chapterIds.length) {
    const found = await CourseChapter.count({ where: { id: chapterIds, subject_id: paper.subject_id, class_level: paper.classGroup.level } });
    if (found !== new Set(chapterIds).size) throw new ApiError(422, 'A chapter does not belong to this subject and class');
  }
  if (submit && !chapterIds.length && !details?.trim()) throw new ApiError(422, 'Choose the chapters or write what the paper covers');
  await row.update({
    chapter_ids: [...new Set(chapterIds)],
    details: details?.trim() || null,
    updated_by: actor.userId,
    ...(submit ? { status: actor.manageContent ? 'approved' : 'submitted', submitted_by: actor.userId, submitted_at: new Date(), return_note: null } : {}),
    ...(submit && actor.manageContent ? { approved_by: actor.userId, approved_at: new Date() } : {}),
  });
  return { saved: true, status: row.status };
};

// Exam office: approve, or send back to the teacher with a note.
const reviewSyllabus = async (campusId, examId, paperId, actor, { approve, note }) => {
  const exam = await findExam(campusId, examId);
  await paperWithClass(exam, paperId);
  const row = await ExamSyllabus.findOne({ where: { exam_paper_id: paperId } });
  if (!row) throw new ApiError(404, 'No syllabus written for this paper yet');
  await row.update(approve
    ? { status: 'approved', approved_by: actor.userId, approved_at: new Date(), return_note: null }
    : { status: 'draft', approved_by: null, approved_at: null, return_note: note?.trim() || 'Please revise' });
  return { status: row.status };
};

// Approved syllabi of a class in an exam (students, printing).
const approvedSyllabiForClass = async (exam, classGroupId) => {
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id, class_group_id: classGroupId },
    include: [{ model: ExamSyllabus, as: 'syllabus', required: true, where: { status: 'approved' } }],
  });
  const ids = [...new Set(papers.flatMap((p) => p.syllabus.chapter_ids ?? []))];
  const chapters = ids.length ? await CourseChapter.findAll({ where: { id: ids } }) : [];
  const byId = new Map(chapters.map((c) => [c.id, c]));
  return new Map(papers.map((p) => [p.id, syllabusDto(p.syllabus, byId)]));
};

// ── Question bank ────────────────────────────────────────────────────────────

const questionDto = (q, actor) => ({
  id: q.id,
  subjectId: q.subject_id,
  level: q.class_level,
  chapterId: q.chapter_id,
  chapter: q.chapter ? { id: q.chapter.id, number: q.chapter.number, title: q.chapter.title } : null,
  type: q.type,
  source: q.source ?? null,
  sourceRef: q.source_ref ?? null,
  text: q.text,
  options: q.options ?? null,
  correctOption: q.correct_option,
  answer: q.answer,
  marks: num(q.marks),
  difficulty: q.difficulty,
  imageUrl: q.image_url,
  timesUsed: q.times_used,
  isActive: q.is_active,
  createdBy: userName(q.createdByUser),
  canEdit: actor ? (actor.manageContent || q.created_by === actor.userId) : false,
});

const cleanQuestion = (d) => {
  const type = d.type;
  if (!TYPES.includes(type)) throw new ApiError(422, 'Unknown question type');
  const text = String(d.text ?? '').trim();
  if (!text) throw new ApiError(422, 'Write the question');
  const out = {
    type, text, marks: Number(d.marks) > 0 ? Number(d.marks) : 1,
    difficulty: ['easy', 'medium', 'hard'].includes(d.difficulty) ? d.difficulty : 'medium',
    answer: d.answer ? String(d.answer).trim() || null : null,
    options: null, correct_option: null,
  };
  // SLO-based or exercise (asked first when a question is written); the SLO / exercise it comes from
  if (d.source !== undefined) {
    if (!['slo', 'exercise'].includes(d.source)) throw new ApiError(422, 'Say whether the question is SLO-based or from an exercise');
    out.source = d.source;
    out.source_ref = d.sourceRef ? String(d.sourceRef).trim().slice(0, 200) || null : null;
  }
  if (type === 'mcq') {
    const options = (Array.isArray(d.options) ? d.options : []).map((o) => String(o?.text ?? o ?? '').trim()).filter(Boolean);
    if (options.length < 2 || options.length > 6) throw new ApiError(422, 'An MCQ needs 2 to 6 options');
    const correct = Number(d.correctOption);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) throw new ApiError(422, 'Mark the correct option');
    out.options = options.map((t) => ({ text: t }));
    out.correct_option = correct;
  }
  if (type === 'matching') {
    // pairs in the right order: [{ left, right }]; the paper prints column B shuffled
    const pairs = (Array.isArray(d.options) ? d.options : [])
      .map((o) => ({ left: String(o?.left ?? '').trim(), right: String(o?.right ?? '').trim() }))
      .filter((o) => o.left && o.right);
    if (pairs.length < 2 || pairs.length > 12) throw new ApiError(422, 'Matching needs 2 to 12 pairs (column A and column B)');
    out.options = pairs;
  }
  if (type === 'true_false') {
    const correct = Number(d.correctOption);
    if (![0, 1].includes(correct)) throw new ApiError(422, 'Choose True or False as the answer');
    out.correct_option = correct;
  }
  return out;
};

const parseJsonField = (v) => {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return v; }
};

const listQuestions = async (campusId, actor, { subjectId, level, chapterId, type, difficulty, source, q, includeInactive, page = 1, limit = 50 }) => {
  assertScope(await scopeOf(campusId, actor), subjectId, level, false, actor);
  const where = { subject_id: subjectId, class_level: level };
  if (!includeInactive) where.is_active = true;
  if (chapterId === 'none') where.chapter_id = null;
  else if (chapterId) where.chapter_id = Array.isArray(chapterId) ? chapterId : Number(chapterId);
  if (type) where.type = typeWhere(type);
  if (difficulty) where.difficulty = difficulty;
  if (source) where.source = source === 'none' ? null : source;
  if (q) where.text = { [Op.like]: `%${q}%` };
  const { rows, count } = await QuestionBankItem.findAndCountAll({
    where,
    include: [
      { model: CourseChapter, as: 'chapter', attributes: ['id', 'number', 'title'] },
      { model: User, as: 'createdByUser', attributes: ['id', 'first_name', 'last_name', 'gender'] },
    ],
    order: [['chapter_id', 'ASC'], ['type', 'ASC'], ['id', 'DESC']],
    limit, offset: (page - 1) * limit,
  });
  const byType = await QuestionBankItem.findAll({
    where: { subject_id: subjectId, class_level: level, is_active: true },
    attributes: ['type', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
    group: ['type'], raw: true,
  });
  return {
    total: count, page, limit,
    counts: Object.fromEntries(byType.map((r) => [r.type, Number(r.n)])),
    questions: rows.map((r) => questionDto(r, actor)),
  };
};

const uploadImage = async (file) => {
  if (!file) return null;
  if (!/^image\//.test(file.mimetype)) throw new ApiError(422, 'The picture must be an image (JPG, PNG, WebP)');
  try {
    return await uploadBufferToCloudinary(file.buffer, IMAGE_FOLDER);
  } catch (err) {
    console.error('[exams] question image upload failed:', err?.message ?? err);
    throw new ApiError(502, 'The picture could not be uploaded right now. Please try again.');
  }
};

const createQuestion = async (campusId, actor, data, file) => {
  const subjectId = Number(data.subjectId);
  const level = Number(data.level);
  assertScope(await scopeOf(campusId, actor), subjectId, level, true, actor);
  const chapterId = data.chapterId ? Number(data.chapterId) : null;
  if (chapterId) {
    const ch = await CourseChapter.findOne({ where: { id: chapterId, subject_id: subjectId, class_level: level } });
    if (!ch) throw new ApiError(422, 'The chapter does not belong to this subject and class');
  }
  if (!['slo', 'exercise'].includes(data.source)) throw new ApiError(422, 'Say first: SLO-based question or exercise question');
  const values = cleanQuestion({ ...data, options: parseJsonField(data.options) });
  const image = await uploadImage(file);
  const row = await QuestionBankItem.create({
    ...values, subject_id: subjectId, class_level: level, chapter_id: chapterId,
    image_url: image?.secure_url ?? null, image_public_id: image?.public_id ?? null, created_by: actor.userId,
  });
  return questionDto(await QuestionBankItem.findByPk(row.id, { include: [{ model: CourseChapter, as: 'chapter' }, { model: User, as: 'createdByUser' }] }), actor);
};

const findQuestionFor = async (campusId, actor, id) => {
  const q = await QuestionBankItem.findByPk(id);
  if (!q) throw new ApiError(404, 'Question not found');
  assertScope(await scopeOf(campusId, actor), q.subject_id, q.class_level, true, actor);
  if (!actor.manageContent && q.created_by !== actor.userId) throw new ApiError(403, 'You can change only the questions you wrote');
  return q;
};

const updateQuestion = async (campusId, actor, id, data, file) => {
  const q = await findQuestionFor(campusId, actor, id);
  const values = cleanQuestion({
    type: data.type ?? q.type, text: data.text ?? q.text, marks: data.marks ?? q.marks, difficulty: data.difficulty ?? q.difficulty,
    answer: data.answer !== undefined ? data.answer : q.answer,
    options: data.options !== undefined ? parseJsonField(data.options) : q.options,
    correctOption: data.correctOption !== undefined ? data.correctOption : q.correct_option,
    ...(data.source !== undefined ? { source: data.source, sourceRef: data.sourceRef } : {}),
  });
  let chapterId = q.chapter_id;
  if (data.chapterId !== undefined) {
    chapterId = data.chapterId ? Number(data.chapterId) : null;
    if (chapterId && !(await CourseChapter.findOne({ where: { id: chapterId, subject_id: q.subject_id, class_level: q.class_level } }))) {
      throw new ApiError(422, 'The chapter does not belong to this subject and class');
    }
  }
  const removeImage = data.removeImage === true || data.removeImage === 'true';
  const image = await uploadImage(file);
  const oldImage = (image || removeImage) ? q.image_public_id : null;
  await q.update({
    ...values, chapter_id: chapterId,
    ...(image ? { image_url: image.secure_url, image_public_id: image.public_id } : {}),
    ...(removeImage && !image ? { image_url: null, image_public_id: null } : {}),
    ...(data.isActive !== undefined ? { is_active: data.isActive === true || data.isActive === 'true' } : {}),
  });
  if (oldImage) await deleteFromCloudinary(oldImage);
  return questionDto(await QuestionBankItem.findByPk(q.id, { include: [{ model: CourseChapter, as: 'chapter' }, { model: User, as: 'createdByUser' }] }), actor);
};

// Used in a paper -> switched off (papers keep their copy); never used -> deleted.
const deleteQuestion = async (campusId, actor, id) => {
  const q = await findQuestionFor(campusId, actor, id);
  if (q.times_used > 0) {
    await q.update({ is_active: false });
    return { removed: false, switchedOff: true };
  }
  const publicId = q.image_public_id;
  await q.destroy();
  if (publicId) await deleteFromCloudinary(publicId);
  return { removed: true };
};

// ── Question papers built in the system ──────────────────────────────────────

// Room to write the answer on the question paper itself (step 74): kind lines (ruled) | four
// (four-line English) | squares (maths) | box (drawing) | none, and how many rows. Not sent = null
// = automatic (by the kind of question; front utils/answerSpace.js).
const SPACE_KINDS = ['lines', 'four', 'squares', 'box', 'none'];
const cleanSpace = (v) => {
  if (!v || !SPACE_KINDS.includes(v.kind)) return null;
  return { kind: v.kind, rows: v.kind === 'none' ? 0 : Math.min(60, Math.max(1, Math.round(Number(v.rows) || 1))) };
};

const DEFAULT_INSTRUCTIONS = 'Attempt all questions. Write your roll number on the answer sheet.';
const ON_PAPER_INSTRUCTIONS = 'Attempt all questions. Write your answers on this paper.';

const sectionTotal = (s) => {
  const marks = (s.questions ?? []).map((q) => Number(q.marks) || 0).sort((a, b) => b - a);
  const attempt = Number(s.attempt) > 0 && Number(s.attempt) < marks.length ? Number(s.attempt) : marks.length;
  return round2(marks.slice(0, attempt).reduce((a, b) => a + b, 0));
};

const qpDto = (p, paper, extra = {}) => ({
  id: p.id,
  paperId: p.exam_paper_id,
  setLabel: p.set_label,
  instructions: p.instructions,
  layout: p.layout === 'separate' ? 'separate' : 'together',
  textSize: p.text_size ?? null, // letters of a paper answered on the paper; null = by the class
  sections: (p.sections ?? []).map((s) => ({ ...s, total: sectionTotal(s) })),
  totalMarks: num(p.total_marks),
  paperTotal: paper ? num(paper.total_marks) : null,
  status: p.status,
  returnNote: p.return_note,
  createdBy: userName(p.createdByUser),
  submittedAt: p.submitted_at,
  approvedAt: p.approved_at,
  ...extra,
});

// Paper making belongs to the exam office (step 38): a teacher (write ExamContent only) makes
// question papers only when the exam office opened it to them for every exam of the campus or
// for this exam (exam_paper_makers). Readers (principal) may look.
const mayMakePapers = async (campusId, actor, examId) => {
  if (actor.manageContent || actor.readContent) return true;
  if (!actor.staffId) return false;
  return Boolean(await ExamPaperMaker.findOne({ where: { campus_id: campusId, staff_id: actor.staffId, exam_id: [null, examId] } }));
};
const assertPaperMaking = async (campusId, actor, examId) => {
  if (!(await mayMakePapers(campusId, actor, examId))) {
    throw new ApiError(403, 'Paper making is done by the exam office. Ask the exam office to open it to you for this exam.');
  }
};

const paperScopeCheck = async (campusId, actor, exam, paper, write) => {
  await assertPaperMaking(campusId, actor, exam.id);
  assertScope(await scopeOf(campusId, actor, exam.session_id), paper.subject_id, paper.classGroup.level, write, actor);
};

const listQuestionPapers = async (campusId, examId, actor) => {
  const exam = await findExam(campusId, examId);
  await assertPaperMaking(campusId, actor, exam.id);
  const scope = await scopeOf(campusId, actor, exam.session_id);
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id },
    include: [
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: ExamQuestionPaper, as: 'questionPapers', required: false, include: [{ model: User, as: 'createdByUser', attributes: ['id', 'first_name', 'last_name', 'gender'] }] },
    ],
    order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], ['paper_date', 'ASC'], ['id', 'ASC']],
  });
  const copies = await copiesOf(papers.filter((p) => p.answer_on_paper).map((p) => p.id));
  return {
    canManage: actor.manageContent,
    papers: papers
      .filter((p) => scope.all || scope.keys.has(`${p.subject_id}-${p.classGroup?.level}`))
      .map((p) => ({
        paperId: p.id,
        classGroupId: p.class_group_id,
        className: p.classGroup?.name,
        level: p.classGroup?.level,
        mode: p.paper_mode === 'oral' ? 'oral' : 'written',
        answerOnPaper: Boolean(p.answer_on_paper),
        copies: copies.get(p.id)?.length ?? 0,
        subjectId: p.subject_id,
        subject: p.subject?.name,
        date: p.paper_date ? String(p.paper_date).slice(0, 10) : null,
        totalMarks: num(p.total_marks),
        sets: (p.questionPapers ?? []).sort((a, b) => a.set_label.localeCompare(b.set_label)).map((q) => ({
          id: q.id, setLabel: q.set_label, status: q.status, totalMarks: num(q.total_marks),
          questions: (q.sections ?? []).reduce((n, s) => n + (s.questions?.length ?? 0), 0), createdBy: userName(q.createdByUser),
        })),
      })),
  };
};

const loadQuestionPaper = async (campusId, id) => {
  const qp = await ExamQuestionPaper.findByPk(id, { include: [{ model: User, as: 'createdByUser', attributes: ['id', 'first_name', 'last_name', 'gender'] }] });
  if (!qp) throw new ApiError(404, 'Question paper not found');
  const paper = await ExamPaper.findByPk(qp.exam_paper_id, {
    include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }, { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] }],
  });
  const exam = await findExam(campusId, paper.exam_id);
  return { qp, paper, exam };
};

const getQuestionPaper = async (campusId, actor, id) => {
  const { qp, paper, exam } = await loadQuestionPaper(campusId, id);
  await paperScopeCheck(campusId, actor, exam, paper, false);
  const syllabi = await ExamSyllabus.findOne({ where: { exam_paper_id: paper.id } });
  return {
    questionPaper: qpDto(qp, paper, {
      canEdit: (qp.status === 'draft' || actor.manageContent) && qp.status !== 'approved' && (actor.manageContent || actor.writeContent),
      canReview: actor.manageContent && qp.status === 'submitted',
    }),
    exam: { id: exam.id, name: exam.name, status: exam.status },
    paper: {
      id: paper.id, subjectId: paper.subject_id, subject: paper.subject?.name, classGroupId: paper.class_group_id, className: paper.classGroup?.name,
      level: paper.classGroup?.level, date: paper.paper_date ? String(paper.paper_date).slice(0, 10) : null,
      startTime: paper.start_time ? String(paper.start_time).slice(0, 5) : null, durationMinutes: paper.duration_minutes, totalMarks: num(paper.total_marks),
      answerOnPaper: Boolean(paper.answer_on_paper),
    },
    syllabusChapterIds: syllabi?.chapter_ids ?? [],
  };
};

const createQuestionPaper = async (campusId, examId, paperId, actor, { setLabel }) => {
  const exam = await findExam(campusId, examId);
  const paper = await paperWithClass(exam, paperId);
  await paperScopeCheck(campusId, actor, exam, paper, true);
  const label = (setLabel ?? '').trim() || String.fromCharCode(65 + await ExamQuestionPaper.count({ where: { exam_paper_id: paper.id } }));
  if (await ExamQuestionPaper.findOne({ where: { exam_paper_id: paper.id, set_label: label } })) throw new ApiError(409, `Set ${label} already exists`);
  const row = await ExamQuestionPaper.create({
    exam_paper_id: paper.id, set_label: label.slice(0, 20), instructions: paper.answer_on_paper ? ON_PAPER_INSTRUCTIONS : DEFAULT_INSTRUCTIONS,
    sections: [
      { key: 's1', title: 'Section A: Objective', instructions: '', type: 'objective', attempt: null, questions: [] },
      { key: 's2', title: 'Section B: Short questions', instructions: 'Answer the following questions briefly.', type: 'short', attempt: null, questions: [] },
      { key: 's3', title: 'Section C: Long questions', instructions: 'Answer the following questions in detail.', type: 'long', attempt: null, questions: [] },
    ],
    created_by: actor.userId, updated_by: actor.userId,
  });
  return { id: row.id };
};

// Saves the paper: sections with question ids + marks; the question content is copied from the
// bank (only questions of this subject and class level).
const saveQuestionPaper = async (campusId, actor, id, { setLabel, instructions, sections, layout, textSize }) => {
  const { qp, paper, exam } = await loadQuestionPaper(campusId, id);
  await paperScopeCheck(campusId, actor, exam, paper, true);
  if (qp.status === 'approved') throw new ApiError(409, 'This paper is approved: the exam office must send it back before it can change');
  if (qp.status === 'submitted' && !actor.manageContent) throw new ApiError(409, 'This paper is with the exam office for approval');
  const ids = [...new Set(sections.flatMap((s) => (s.questions ?? []).map((q) => Number(q.questionId))))];
  const bank = ids.length ? await QuestionBankItem.findAll({ where: { id: ids, subject_id: paper.subject_id, class_level: paper.classGroup.level } }) : [];
  const byId = new Map(bank.map((q) => [q.id, q]));
  if (bank.length !== ids.length) throw new ApiError(422, 'A question is not from this subject\'s question bank');
  const clean = sections.map((s, i) => ({
    key: String(s.key || `s${i + 1}`).slice(0, 20),
    title: String(s.title ?? '').trim().slice(0, 150) || `Section ${String.fromCharCode(65 + i)}`,
    instructions: String(s.instructions ?? '').trim().slice(0, 500) || null,
    type: SECTION_TYPES.includes(s.type) ? s.type : null,
    attempt: Number(s.attempt) > 0 ? Number(s.attempt) : null,
    questions: (s.questions ?? []).map((q) => {
      const b = byId.get(Number(q.questionId));
      return {
        questionId: b.id, type: b.type, text: b.text, options: b.options, correctOption: b.correct_option, answer: b.answer,
        imageUrl: b.image_url, marks: Number(q.marks) > 0 ? round2(Number(q.marks)) : num(b.marks),
        ...(cleanSpace(q.space) ? { space: cleanSpace(q.space) } : {}),
      };
    }),
  }));
  if (clean.some((s) => s.attempt && s.attempt > s.questions.length)) throw new ApiError(422, '"Attempt any" cannot be more than the questions in the section');
  if (setLabel !== undefined && setLabel.trim() && setLabel.trim() !== qp.set_label) {
    if (await ExamQuestionPaper.findOne({ where: { exam_paper_id: paper.id, set_label: setLabel.trim(), id: { [Op.ne]: qp.id } } })) {
      throw new ApiError(409, `Set ${setLabel.trim()} already exists`);
    }
  }
  await qp.update({
    ...(setLabel?.trim() ? { set_label: setLabel.trim().slice(0, 20) } : {}),
    instructions: instructions?.trim() || null,
    ...(layout ? { layout: layout === 'separate' ? 'separate' : 'together' } : {}),
    ...(textSize !== undefined ? { text_size: textSize || null } : {}),
    sections: clean,
    total_marks: round2(clean.reduce((a, s) => a + sectionTotal(s), 0)),
    updated_by: actor.userId,
  });
  return getQuestionPaper(campusId, actor, id);
};

const submitQuestionPaper = async (campusId, actor, id) => {
  const { qp, paper, exam } = await loadQuestionPaper(campusId, id);
  await paperScopeCheck(campusId, actor, exam, paper, true);
  if (qp.status !== 'draft') throw new ApiError(409, 'This paper is already submitted');
  const count = (qp.sections ?? []).reduce((n, s) => n + (s.questions?.length ?? 0), 0);
  if (!count) throw new ApiError(422, 'Add questions first');
  if (num(qp.total_marks) !== num(paper.total_marks)) {
    throw new ApiError(422, `The paper adds up to ${num(qp.total_marks)} marks but the date sheet says ${num(paper.total_marks)}`);
  }
  await qp.update(actor.manageContent
    ? { status: 'approved', submitted_at: new Date(), approved_by: actor.userId, approved_at: new Date(), return_note: null }
    : { status: 'submitted', submitted_at: new Date(), return_note: null });
  if (qp.status === 'approved') await countUse(qp);
  return getQuestionPaper(campusId, actor, id);
};

const countUse = async (qp) => {
  const ids = (qp.sections ?? []).flatMap((s) => s.questions.map((q) => q.questionId));
  if (ids.length) await QuestionBankItem.increment('times_used', { where: { id: ids } });
};

// Exam office: approve (locks it, counts the questions as used) or send back with a note.
const reviewQuestionPaper = async (campusId, actor, id, { approve, note }) => {
  const { qp } = await loadQuestionPaper(campusId, id);
  if (approve) {
    if (qp.status === 'approved') throw new ApiError(409, 'Already approved');
    await qp.update({ status: 'approved', approved_by: actor.userId, approved_at: new Date(), return_note: null });
    await countUse(qp);
  } else {
    if (qp.status === 'approved') {
      // printed copies carry this paper's questions: it cannot change under them (step 74)
      const printed = await ExamPaperCopy.count({ where: { question_paper_id: qp.id } });
      if (printed) throw new ApiError(409, `${printed} copies with serial numbers are printed from this paper. Delete the unused copies first (Copies), then send it back.`);
      const ids = (qp.sections ?? []).flatMap((s) => s.questions.map((q) => q.questionId));
      if (ids.length) await QuestionBankItem.decrement('times_used', { where: { id: ids, times_used: { [Op.gt]: 0 } } });
    }
    await qp.update({ status: 'draft', approved_by: null, approved_at: null, return_note: note?.trim() || 'Please revise' });
  }
  return getQuestionPaper(campusId, actor, id);
};

const deleteQuestionPaper = async (campusId, actor, id) => {
  const { qp, paper, exam } = await loadQuestionPaper(campusId, id);
  await paperScopeCheck(campusId, actor, exam, paper, true);
  if (qp.status !== 'draft' && !actor.manageContent) throw new ApiError(409, 'Only a draft can be deleted');
  if (qp.status === 'approved') throw new ApiError(409, 'Send the paper back to draft before deleting it');
  await qp.destroy();
};

// Printed copies with serial numbers of a set answered on the question paper (step 74): who may
// open the paper sees them; only the exam office makes / prints them (checked by the route).
const copiesContext = async (campusId, actor, id) => {
  const ctx = await loadQuestionPaper(campusId, id);
  await paperScopeCheck(campusId, actor, ctx.exam, ctx.paper, false);
  return ctx;
};
const listCopies = async (campusId, actor, id) => copiesView(await copiesContext(campusId, actor, id));
const addCopies = async (campusId, actor, id, body) => makeCopies(await copiesContext(campusId, actor, id), body, actor.userId);
const printCopiesAgain = async (campusId, actor, id, body) => reprintCopies(await copiesContext(campusId, actor, id), body);
const deleteUnusedCopies = async (campusId, actor, id) => removeUnusedCopies(await copiesContext(campusId, actor, id));

// Random questions from the bank for a section ("Pick for me"): by type, chapters, difficulty,
// leaving out questions already on the paper; least-used questions first, then random.
const suggestQuestions = async (campusId, actor, id, { type, count = 5, chapterIds = [], difficulty, source, excludeIds = [] }) => {
  const { paper, exam } = await loadQuestionPaper(campusId, id);
  await paperScopeCheck(campusId, actor, exam, paper, true);
  const where = { subject_id: paper.subject_id, class_level: paper.classGroup.level, is_active: true };
  if (type) where.type = typeWhere(type);
  if (difficulty) where.difficulty = difficulty;
  if (source) where.source = source === 'none' ? null : source;
  if (chapterIds.length) where.chapter_id = chapterIds;
  if (excludeIds.length) where.id = { [Op.notIn]: excludeIds };
  const pool = await QuestionBankItem.findAll({ where, include: [{ model: CourseChapter, as: 'chapter', attributes: ['id', 'number', 'title'] }] });
  const shuffled = pool.map((q) => ({ q, r: q.times_used + Math.random() })).sort((a, b) => a.r - b.r).map((x) => x.q);
  return { available: pool.length, questions: shuffled.slice(0, Math.min(Number(count) || 5, 50)).map((q) => questionDto(q, actor)) };
};

module.exports = {
  mySubjects, listChapters, addChapters, updateChapter, deleteChapter,
  listSyllabi, saveSyllabus, reviewSyllabus, approvedSyllabiForClass,
  listQuestions, createQuestion, updateQuestion, deleteQuestion,
  listQuestionPapers, getQuestionPaper, createQuestionPaper, saveQuestionPaper, submitQuestionPaper,
  reviewQuestionPaper, deleteQuestionPaper, suggestQuestions, mayMakePapers,
  listCopies, addCopies, printCopiesAgain, deleteUnusedCopies, setAnswerOnPaper,
};
