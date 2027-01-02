const { Op } = require('sequelize');
const {
  sequelize, Exam, SchoolExam, ExamPaper, ExamAwardList, ExamMark, ExamCandidate, ExamPaperFile, ExamPaperCopy,
  ClassGroup, Section, Subject, Enrollment, Student, ExamSeat, ExamRoom, ExamPaperTeacher, Staff, StaffPosting,
} = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const {
  DEFAULT_GRADE_SCALE, STATUSES, isExamSubject, num, scaleOf, passMarksOf, passPercentOf, partsOf, subjectTeachers, levelPaperMap, findExam,
} = require('../utils/examRules');
const { onPaperDefault } = require('./paperCopies.service');
const { weightageValues, refitPaperMarks } = require('../utils/paperWeightage');
const { exclusionsOf, keepIn } = require('../utils/exclusions');

const day = (d) => (d ? String(d).slice(0, 10) : null);
const time = (t) => (t ? String(t).slice(0, 5) : null);

// How the overall result of the session is worked out on this exam's result card (step 32):
//   this     = this exam only ("one examination marks policy"; the default)
//   sum      = the totals and marks of the chosen exams added
//   weighted = each chosen exam's percentage times its weight (out of the weights added)
const POLICY_NOTES = {
  this: 'Result declared according to one examination marks policy',
  sum: 'Result declared according to the marks of all examinations added',
  weighted: 'Result declared according to weighted examination marks',
};
const policyOf = (exam) => {
  let p = exam.overall_policy;
  if (typeof p === 'string') { try { p = JSON.parse(p); } catch { p = null; } }
  const mode = ['this', 'sum', 'weighted'].includes(p?.mode) ? p.mode : 'this';
  const exams = mode === 'this' ? [] : (Array.isArray(p?.exams) ? p.exams : [])
    .map((x) => ({ examId: Number(x.examId), weight: x.weight === null || x.weight === undefined ? null : Number(x.weight) }))
    .filter((x) => x.examId > 0);
  return { mode, exams, note: p?.note || POLICY_NOTES[mode] };
};

const cleanPolicy = async (exam, raw) => {
  if (raw === null) return null;
  const mode = ['this', 'sum', 'weighted'].includes(raw.mode) ? raw.mode : 'this';
  if (mode === 'this') return { mode, note: raw.note?.trim() || null };
  const ids = [...new Set((raw.exams ?? []).map((x) => Number(x.examId)).filter((x) => x > 0))];
  if (!ids.includes(exam.id)) ids.push(exam.id);
  const same = await Exam.findAll({ where: { id: ids, campus_id: exam.campus_id, session_id: exam.session_id }, attributes: ['id'] });
  if (same.length !== ids.length) throw new ApiError(422, 'Overall result: every exam must be of this campus and session');
  const exams = ids.map((id) => {
    const w = raw.exams?.find((x) => Number(x.examId) === id)?.weight;
    return { examId: id, weight: mode === 'weighted' ? Number(w ?? 0) : null };
  });
  if (mode === 'weighted' && !(exams.reduce((a, x) => a + x.weight, 0) > 0)) throw new ApiError(422, 'Overall result: give the exams a weight (e.g. 30 and 70)');
  if (exams.length < 2) throw new ApiError(422, 'Overall result: choose at least two exams (or "this exam only")');
  return { mode, exams, note: raw.note?.trim() || null };
};

const examDto = (exam, extra = {}) => ({
  id: exam.id,
  campusId: exam.campus_id,
  sessionId: exam.session_id,
  name: exam.name,
  kind: exam.kind,
  startDate: day(exam.start_date),
  endDate: day(exam.end_date),
  status: exam.status,
  passPercent: num(exam.pass_percent),
  // step 64: 'paper' = pass every paper (single paper policy), 'aggregate' = the total % decides
  passPolicy: exam.pass_policy === 'aggregate' ? 'aggregate' : 'paper',
  resultDeclareOn: day(exam.result_declare_on),
  gradeScale: scaleOf(exam),
  instructions: exam.instructions,
  datesheetRules: exam.datesheet_rules ?? null,
  rollPrefix: exam.roll_prefix,
  schoolExamId: exam.school_exam_id ?? null,
  resultsPublishedAt: exam.results_published_at,
  overallPolicy: policyOf(exam),
  attendanceFromRegister: exam.attendance_from_register !== false,
  checkSheetPages: exam.check_sheet_pages !== false,
  ...extra,
});

const paperDto = (p, exam) => ({
  id: p.id,
  classGroupId: p.class_group_id,
  subjectId: p.subject_id,
  subject: p.subject?.name ?? null,
  date: day(p.paper_date),
  startTime: time(p.start_time),
  durationMinutes: p.duration_minutes,
  totalMarks: num(p.total_marks),
  objMarks: partsOf(p).obj,
  subjMarks: partsOf(p).subj,
  // weightage (step 65): marks for attendance / class performance inside the total; paperMarks = the rest
  attendanceMarks: partsOf(p).att,
  performanceMarks: partsOf(p).perf,
  paperMarks: partsOf(p).core,
  // written = answer sheets + a seat in the sitting plan; oral = neither (step 42)
  mode: p.paper_mode === 'oral' ? 'oral' : 'written',
  // answered on the question paper itself, no answer sheet (step 74; set in Paper making)
  answerOnPaper: Boolean(p.answer_on_paper),
  // own pass % (null = the exam's), the % in force and the marks it means (step 56)
  passPercent: num(p.pass_percent),
  effectivePassPercent: passPercentOf(p, exam),
  effectivePassMarks: passMarksOf(p, exam),
  // postponed (step 37): the original date, shown "Postponed (was …)" (not when moved back to it)
  postponedFrom: p.postponed_from && day(p.postponed_from) !== day(p.paper_date) ? day(p.postponed_from) : null,
  postponeReason: p.postponed_from && day(p.postponed_from) !== day(p.paper_date) ? p.postpone_reason : null,
});

const paperOrder = [['paper_date', 'ASC'], ['start_time', 'ASC'], ['id', 'ASC']];

// ── Exams ─────────────────────────────────────────────────────────────────────

const listExams = async (campusId, sessionId) => {
  const exams = await Exam.findAll({
    where: { campus_id: campusId, ...(sessionId ? { session_id: sessionId } : {}) },
    order: [['start_date', 'DESC'], ['id', 'DESC']],
  });
  const ids = exams.map((e) => e.id);
  const counts = ids.length ? await ExamPaper.findAll({
    where: { exam_id: ids },
    attributes: ['exam_id', [sequelize.fn('COUNT', sequelize.col('id')), 'papers'],
      [sequelize.fn('COUNT', sequelize.fn('DISTINCT', sequelize.col('class_group_id'))), 'classes']],
    group: ['exam_id'],
    raw: true,
  }) : [];
  const byExam = new Map(counts.map((c) => [c.exam_id, c]));
  return exams.map((e) => examDto(e, {
    papers: Number(byExam.get(e.id)?.papers ?? 0),
    classes: Number(byExam.get(e.id)?.classes ?? 0),
  }));
};

// The classes of the exam's session (with sections), each with its subjects from the timetable
// and its papers in this exam: what the date sheet screen needs.
const getExam = async (campusId, examId) => {
  const exam = await findExam(campusId, examId);
  const [classes, papers, teachers] = await Promise.all([
    ClassGroup.findAll({
      where: { campus_id: campusId, session_id: exam.session_id },
      include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }],
      order: [['level', 'ASC'], ['name', 'ASC'], [{ model: Section, as: 'sections' }, 'name', 'ASC']],
    }),
    ExamPaper.findAll({ where: { exam_id: exam.id }, include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }], order: paperOrder }),
    // the timetable only (no papers, no appointments): what each class is taught
    subjectTeachers(campusId, exam.session_id, { withParts: false }),
  ]);
  const lists = await levelPaperMap();
  // every exam subject of the school (Subjects page: "Timetable and exams" or "Exams only"): the
  // date sheet can add a paper outside the class's timetable
  const all = await Subject.findAll({
    attributes: ['id', 'name', 'used_for', 'parent_subject_id'],
    include: [{ model: Subject, as: 'parent', attributes: ['id', 'name'] }],
    order: [['name', 'ASC']],
  });
  const examSubject = new Map(all.filter((x) => isExamSubject(x)).map((x) => [x.id, x]));
  const allSubjects = [...examSubject.values()].map((x) => ({
    id: x.id, name: x.name, usedFor: x.used_for, examOnly: x.used_for === 'exam', splitFrom: x.parent?.name ?? null,
  }));
  const { defaults, appointed, staff } = await markersOf(campusId, exam.session_id, classes.flatMap((c) => c.sections.map((s) => s.id)));

  return examDto(exam, {
    allSubjects,
    classes: classes.map((c) => {
      // the class's exam papers: each subject taught here (timetable), or the papers set for it
      // in this class level on Examination → Subject papers (English → Textbook, Grammar, Oral)
      const timetableSubjects = new Map();
      for (const key of teachers.keys()) {
        const [cg, , subj] = key.split('-').map(Number);
        if (cg !== c.id || !examSubject.has(subj)) continue;
        const papersOf = lists.get(`${subj}-${c.level}`) ?? [{ id: subj }];
        for (const p of papersOf) if (examSubject.has(p.id)) timetableSubjects.set(p.id, examSubject.get(p.id).name);
      }
      return {
        id: c.id,
        name: c.name,
        level: c.level,
        academicLevel: c.academic_level,
        sections: c.sections.map((s) => ({ id: s.id, name: s.name })),
        timetableSubjects: [...timetableSubjects].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
        papers: papers.filter((p) => p.class_group_id === c.id).map((p) => paperDto(p, exam)),
        // who enters the marks: `teachers` = the timetable teacher(s) of each subject (and of its
        // papers) per section, the default; `appointed` = chosen on the date sheet / Subject
        // papers (staff id, null = the exam office). { [subjectId]: { [sectionId]: … } }
        markers: classMarkers(c, defaults, appointed),
      };
    }),
    staff,
  });
};

// Who enters the marks of each paper, per section (campus + session): the timetable teachers
// (`defaults`, with the papers of a subject, never the appointments), the appointments
// (exam_paper_teachers; a teacher no longer posted at the campus is dropped = the default counts
// again, as in subjectTeachers) and the campus's TEACHERS (the pickers: "Available for Timetable"
// postings only, the same list as the timetable; office / support staff are not offered).
const markersOf = async (campusId, sessionId, sectionIds, { transaction = null, withDefaults = true } = {}) => {
  const [defaults, rows, postings] = await Promise.all([
    withDefaults ? subjectTeachers(campusId, sessionId, { withParts: true, withAppointed: false }) : null,
    sectionIds.length ? ExamPaperTeacher.findAll({
      where: { campus_id: campusId, section_id: sectionIds }, attributes: ['section_id', 'subject_id', 'staff_id'], raw: true, transaction,
    }) : [],
    StaffPosting.findAll({
      where: { campus_id: campusId, is_active: true }, attributes: ['staff_id', 'is_timetable_eligible'],
      include: [{ model: Staff, as: 'staff', required: true, attributes: ['id', 'full_name', 'gender'] }],
      transaction,
    }),
  ]);
  const staffById = new Map(postings.map((p) => [p.staff.id, { id: p.staff.id, name: p.staff.full_name }]));
  const appointed = new Map();
  for (const r of rows) {
    if (r.staff_id != null && !staffById.has(r.staff_id)) continue;
    appointed.set(`${r.section_id}-${r.subject_id}`, r.staff_id);
  }
  const plain = (n) => n.replace(/^(Mr\.|Miss)\s+/i, '');
  const teacherIds = new Set(postings.filter((p) => p.is_timetable_eligible).map((p) => p.staff_id));
  const staff = [...staffById.values()].filter((x) => teacherIds.has(x.id)).sort((a, b) => plain(a.name).localeCompare(plain(b.name)));
  return { defaults, appointed, staff };
};

const classMarkers = (cls, defaults, appointed) => {
  const teachers = {};
  const chosen = {};
  const sections = new Set(cls.sections.map((s) => s.id));
  for (const [key, list] of defaults) {
    const [cg, sec, subj] = key.split('-').map(Number);
    if (cg !== cls.id || !list.length) continue;
    (teachers[subj] ??= {})[sec] = list;
  }
  for (const [key, staffId] of appointed) {
    const [sec, subj] = key.split('-').map(Number);
    if (!sections.has(sec)) continue;
    (chosen[subj] ??= {})[sec] = staffId;
  }
  return { teachers, appointed: chosen };
};

// Which papers still have nobody to enter the marks, per class: [`<prefix>General Viva (A, B)`].
// `classes` [{ id, name, sections [{ id, name }] }] of ONE campus; `markers` = choices about to be
// saved (teacher = back to the timetable teacher, office / staff = chosen). A section counts as
// covered by its timetable teacher(s) (and the papers of that subject), a saved appointment or a
// chosen marker. `prefix(cls)` names the class in the message (copy / both campuses).
const markerGaps = async ({ campusId, sessionId, classes, subjectIds, markers = [], prefix = () => '', transaction = null }) => {
  const sectionIds = classes.flatMap((c) => c.sections.map((x) => x.id));
  if (!sectionIds.length || !subjectIds.length) return [];
  const { defaults, appointed } = await markersOf(campusId, sessionId, sectionIds, { transaction });
  const chosen = new Map(markers.map((m) => [`${m.sectionId}-${m.subjectId}`, m.mode]));
  const names = new Map((await Subject.findAll({ where: { id: subjectIds }, attributes: ['id', 'name'], transaction })).map((x) => [x.id, x.name]));
  const gaps = [];
  for (const cls of classes) {
    for (const subj of subjectIds) {
      const open = cls.sections.filter((sec) => {
        const k = `${sec.id}-${subj}`;
        const mode = chosen.get(k);
        if (mode === 'office' || mode === 'staff') return false;
        if (mode !== 'teacher' && appointed.has(k)) return false;
        return !defaults.get(`${cls.id}-${sec.id}-${subj}`)?.length;
      });
      if (open.length) gaps.push(`${prefix(cls)}${names.get(subj) ?? 'a paper'} (${open.length === cls.sections.length ? 'every section' : open.map((x) => x.name).join(', ')})`);
    }
  }
  return gaps;
};
const gapError = (gaps) => new ApiError(422, `Choose who enters the marks: ${gaps.join('; ')}`);

const cleanScale = (scale) => {
  if (!scale) return null;
  const rows = scale
    .map((g) => ({ grade: String(g.grade ?? '').trim(), min: Number(g.min), remark: String(g.remark ?? '').trim() || null }))
    .filter((g) => g.grade && Number.isFinite(g.min) && g.min >= 0 && g.min <= 100);
  if (!rows.length) throw new ApiError(422, 'The grade scale needs at least one grade');
  if (new Set(rows.map((g) => g.min)).size !== rows.length) throw new ApiError(422, 'Two grades cannot start at the same percentage');
  rows.sort((a, b) => b.min - a.min);
  if (rows[rows.length - 1].min !== 0) throw new ApiError(422, 'The lowest grade must start at 0%');
  return rows;
};

const fields = (data) => {
  const out = {};
  if (data.name !== undefined) out.name = data.name.trim();
  if (data.kind !== undefined) out.kind = data.kind;
  if (data.startDate !== undefined) out.start_date = data.startDate || null;
  if (data.endDate !== undefined) out.end_date = data.endDate || null;
  if (data.passPercent !== undefined) out.pass_percent = data.passPercent;
  if (data.passPolicy !== undefined) out.pass_policy = data.passPolicy === 'aggregate' ? 'aggregate' : 'paper';
  if (data.resultDeclareOn !== undefined) out.result_declare_on = data.resultDeclareOn || null;
  if (data.gradeScale !== undefined) out.grade_scale = cleanScale(data.gradeScale);
  if (data.instructions !== undefined) out.instructions = data.instructions?.trim() || null;
  if (data.datesheetRules !== undefined) out.datesheet_rules = data.datesheetRules?.trim() || null;
  if (data.rollPrefix !== undefined) out.roll_prefix = data.rollPrefix?.trim() || null;
  if (out.start_date && out.end_date && out.end_date < out.start_date) throw new ApiError(422, 'The end date cannot be before the start date');
  return out;
};

const createExam = async (campusId, userId, data) => {
  const exam = await Exam.create({
    campus_id: campusId,
    session_id: data.sessionId,
    grade_scale: DEFAULT_GRADE_SCALE,
    ...fields(data),
    status: 'draft',
    created_by: userId,
    updated_by: userId,
  });
  return examDto(exam);
};

const updateExam = async (campusId, examId, userId, data) => {
  const exam = await findExam(campusId, examId);
  const patch = fields(data);
  const changes = (k, cur) => patch[k] !== undefined && String(patch[k] ?? '') !== String(cur ?? '');
  if (exam.status === 'published' && (patch.pass_percent !== undefined || patch.grade_scale !== undefined
    || changes('pass_policy', exam.pass_policy) || changes('result_declare_on', day(exam.result_declare_on)))) {
    throw new ApiError(409, 'Results are published: take them back (Unpublish) before changing the pass mark, pass policy, declaration date or grades');
  }
  if (patch.start_date !== undefined || patch.end_date !== undefined) {
    const s = patch.start_date !== undefined ? patch.start_date : day(exam.start_date);
    const e = patch.end_date !== undefined ? patch.end_date : day(exam.end_date);
    if (s && e && e < s) throw new ApiError(422, 'The end date cannot be before the start date');
  }
  if (data.overallPolicy !== undefined) {
    if (exam.status === 'published') throw new ApiError(409, 'Results are published: take them back (Unpublish) before changing the overall result');
    patch.overall_policy = await cleanPolicy(exam, data.overallPolicy);
  }
  await exam.update({ ...patch, updated_by: userId });
  return examDto(exam);
};

// Moving forward needs papers; publishing needs every award list submitted (or `force`).
const setStatus = async (campusId, examId, userId, status, { force = false } = {}) => {
  const exam = await findExam(campusId, examId);
  if (!STATUSES.includes(status)) throw new ApiError(422, 'Unknown status');
  if (exam.status === status) return examDto(exam);
  const papers = await ExamPaper.count({ where: { exam_id: exam.id } });
  if (status !== 'draft' && !papers) throw new ApiError(422, 'Add the date sheet (papers) first');
  if (status === 'published' && !force) {
    const { missing } = await awardListCompletion(exam);
    if (missing > 0) {
      throw new ApiError(409, `${missing} award list(s) are not submitted yet. Submit them, or publish anyway.`);
    }
  }
  const was = exam.status;
  const unpublished = was === 'published' && status !== 'published';
  await sequelize.transaction(async (transaction) => {
    await exam.update({
      status,
      updated_by: userId,
      ...(status === 'published' ? { results_published_at: new Date(), results_published_by: userId } : {}),
      ...(unpublished ? { results_published_at: null, results_published_by: null } : {}),
    }, { transaction });
    // results taken back: the DMC signatures are cancelled (signed again after publishing)
    if (unpublished) await require('../../signatures/services/signatures.service').voidDmcSignatures(exam.id, 'Results taken back (unpublished)', userId, transaction);
  });
  // the parents: date sheet out / results out (or what is not sent yet taken back)
  if (status === 'scheduled' && !unpublished && was === 'draft') tell('dateSheet', exam.id);
  if (status === 'draft') tell('examTakenBack', exam.id, 'exam_datesheet');
  if (status === 'published') tell('results', exam.id);
  if (unpublished) tell('examTakenBack', exam.id, 'exam_result');
  return examDto(exam);
};

// How many (paper, section) award lists exist vs. are expected (sections of each paper's class
// that have students).
const awardListCompletion = async (exam) => {
  const papers = await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['id', 'class_group_id'] });
  if (!papers.length) return { expected: 0, submitted: 0, missing: 0 };
  const sections = await Enrollment.findAll({
    where: { session_id: exam.session_id, campus_id: exam.campus_id, class_group_id: [...new Set(papers.map((p) => p.class_group_id))], status: STUDIED_SESSION },
    attributes: ['class_group_id', 'section_id'],
    group: ['class_group_id', 'section_id'],
    raw: true,
  });
  const lists = await ExamAwardList.findAll({ where: { exam_paper_id: papers.map((p) => p.id), status: 'submitted' }, attributes: ['exam_paper_id', 'section_id'], raw: true });
  // a class / section left out of the exam (step 38) has no award lists to fill
  const ex = await exclusionsOf(exam.id);
  for (let i = sections.length - 1; i >= 0; i -= 1) if (ex.sectionOut(sections[i].class_group_id, sections[i].section_id)) sections.splice(i, 1);
  const done = new Set(lists.map((l) => `${l.exam_paper_id}-${l.section_id}`));
  let expected = 0;
  let submitted = 0;
  for (const p of papers) {
    for (const s of sections.filter((x) => x.class_group_id === p.class_group_id)) {
      expected += 1;
      if (done.has(`${p.id}-${s.section_id}`)) submitted += 1;
    }
  }
  return { expected, submitted, missing: expected - submitted };
};

const deleteExam = async (campusId, examId) => {
  const exam = await findExam(campusId, examId);
  const papers = await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['id'] });
  const marks = papers.length ? await ExamMark.count({ where: { exam_paper_id: papers.map((p) => p.id) } }) : 0;
  if (marks) throw new ApiError(409, 'Marks have been entered for this exam: it cannot be deleted');
  const files = papers.length ? await ExamPaperFile.count({ where: { exam_paper_id: papers.map((p) => p.id) } }) : 0;
  if (files) throw new ApiError(409, 'Papers (files) are uploaded for this exam: delete them first');
  const schoolExamId = exam.school_exam_id;
  await exam.destroy();
  // part of a school exam (both campuses): a school exam left with one campus is ended (the other
  // campus keeps its exam as an ordinary one)
  if (schoolExamId) {
    const left = await Exam.findAll({ where: { school_exam_id: schoolExamId }, attributes: ['id'] });
    if (left.length < 2) {
      if (left.length) await Exam.update({ school_exam_id: null }, { where: { id: left.map((e) => e.id) } });
      await SchoolExam.destroy({ where: { id: schoolExamId } });
    }
  }
};

// ── Date sheet: the papers of one class ──────────────────────────────────────

// Replaces the class's papers with `papers` [{ id?, subjectId, date, startTime, durationMinutes,
// totalMarks, objMarks, mode, passPercent }] (passPercent empty = the exam's pass %). A paper left out is removed (only if it has no marks / files).
// `markers` [{ sectionId, subjectId, mode teacher | office | staff, staffId }] = who enters the
// marks, saved with the papers. `requireMarkers` (the campus date sheet): every paper needs
// someone in every section of the class (its timetable teacher, a chosen teacher or the exam
// office), else 422 naming them.
const saveClassPapers = async (campusId, examId, classGroupId, papers, { markers = [], requireMarkers = false, userId = null } = {}) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: unpublish them before changing the date sheet');
  const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: campusId, session_id: exam.session_id } });
  if (!cls) throw new ApiError(404, 'Class not found in this exam\'s session');

  const subjectIds = papers.map((p) => p.subjectId);
  if (new Set(subjectIds).size !== subjectIds.length) throw new ApiError(422, 'A subject appears twice for this class');
  for (const p of papers) {
    const total = Number(p.totalMarks);
    const pass = p.passPercent === null || p.passPercent === undefined || p.passPercent === '' ? null : Number(p.passPercent);
    if (!(total > 0)) throw new ApiError(422, 'Total marks must be more than 0');
    if (pass !== null && !(pass > 0 && pass <= 100)) throw new ApiError(422, 'Pass percentage must be more than 0 and at most 100');
    const obj = p.objMarks === null || p.objMarks === undefined || p.objMarks === '' ? 0 : Number(p.objMarks);
    if (!(obj >= 0 && obj <= total)) throw new ApiError(422, 'Objective / Oral marks must be between 0 and the total marks');
    // attendance / class performance marks inside the total (step 65); obj must fit the rest
    Object.assign(p, { weight: weightageValues(p, total, obj) });
    if (exam.start_date && p.date && p.date < day(exam.start_date)) throw new ApiError(422, `A paper date (${p.date}) is before the exam starts`);
    if (exam.end_date && p.date && p.date > day(exam.end_date)) throw new ApiError(422, `A paper date (${p.date}) is after the exam ends`);
  }
  const found = await Subject.findAll({ where: { id: subjectIds }, attributes: ['id', 'name', 'used_for'] });
  if (found.length !== new Set(subjectIds).size) throw new ApiError(422, 'Unknown subject');
  const notExam = found.find((x) => !isExamSubject(x));
  if (notExam) throw new ApiError(422, `${notExam.name} is not an exam subject (Subjects page: Timetable only)`);

  const sections = await Section.findAll({ where: { class_group_id: cls.id }, attributes: ['id', 'name'], order: [['name', 'ASC']] });
  const sectionIds = new Set(sections.map((x) => x.id));
  const paperSubjects = new Set(subjectIds);
  if (markers.some((m) => !sectionIds.has(m.sectionId))) throw new ApiError(422, 'A section is not in this class');
  if (markers.some((m) => !paperSubjects.has(m.subjectId))) throw new ApiError(422, 'Who enters the marks: that paper is not on this date sheet');
  const { checkAppointments, writeAppointments } = require('./subjectPapers.service');
  await checkAppointments(campusId, exam.session_id, markers);
  if (requireMarkers && papers.length) {
    const gaps = await markerGaps({ campusId, sessionId: exam.session_id, classes: [{ id: cls.id, name: cls.name, sections }], subjectIds, markers });
    if (gaps.length) throw gapError(gaps);
  }

  await sequelize.transaction(async (transaction) => {
    const existing = await ExamPaper.findAll({ where: { exam_id: exam.id, class_group_id: classGroupId }, transaction });
    const onPaper = papers.some((p) => !existing.some((e) => e.subject_id === p.subjectId))
      && await onPaperDefault(exam, classGroupId, { transaction });
    const keep = new Set(papers.map((p) => p.subjectId));
    for (const old of existing.filter((e) => !keep.has(e.subject_id))) {
      const copies = await ExamPaperCopy.count({ where: { exam_paper_id: old.id }, transaction });
      if (copies) {
        const subj = await Subject.findByPk(old.subject_id, { transaction });
        throw new ApiError(409, `${subj?.name ?? 'A paper'} has ${copies} printed copies with serial numbers: delete them first (Paper making → the set → Copies)`);
      }
      const used = await ExamMark.count({ where: { exam_paper_id: old.id }, transaction })
        + await ExamPaperFile.count({ where: { exam_paper_id: old.id }, transaction });
      if (used) {
        const subj = await Subject.findByPk(old.subject_id, { transaction });
        throw new ApiError(409, `${subj?.name ?? 'A paper'} already has marks or files: it cannot be removed`);
      }
      await old.destroy({ transaction });
    }
    for (const p of papers) {
      const values = {
        paper_date: p.date || null,
        start_time: p.startTime || null,
        duration_minutes: p.durationMinutes || null,
        total_marks: p.totalMarks,
        obj_marks: p.objMarks ? Number(p.objMarks) : null,
        ...p.weight,
        ...(p.mode ? { paper_mode: p.mode === 'oral' ? 'oral' : 'written' } : {}),
        pass_percent: p.passPercent === '' || p.passPercent === undefined || p.passPercent === null ? null : Number(p.passPercent),
        pass_marks: null,
        note: null,
      };
      const row = existing.find((e) => e.subject_id === p.subjectId);
      if (row) {
        if (exam.status !== 'draft' && num(row.total_marks) !== Number(p.totalMarks)) {
          const marked = await ExamMark.count({ where: { exam_paper_id: row.id, marks: { [Op.gt]: Number(p.totalMarks) } }, transaction });
          if (marked) throw new ApiError(409, 'Some students already have more marks than the new total');
        }
        // marks entered in two parts must still fit the parts (Objective / Oral, Subjective)
        const next = partsOf(values);
        if (num(row.obj_marks) !== (values.obj_marks ?? null) || num(row.total_marks) !== Number(p.totalMarks)) {
          const over = await ExamMark.count({
            where: { exam_paper_id: row.id, [Op.or]: [{ obj_obtained: { [Op.gt]: next.obj } }, { subj_obtained: { [Op.gt]: next.subj } }] },
            transaction,
          });
          if (over) throw new ApiError(409, 'Some students already have more Objective / Subjective marks than the new parts allow');
        }
        // attendance / class performance parts changed: the stored marks follow (step 65)
        await refitPaperMarks(exam, row, partsOf(row), next, transaction);
        // an oral paper has nothing to write on (step 74)
        if (values.paper_mode === 'oral' && row.answer_on_paper) {
          if (await ExamPaperCopy.count({ where: { exam_paper_id: row.id }, transaction })) throw new ApiError(409, 'Copies with serial numbers are printed: this paper stays written');
          values.answer_on_paper = false;
        }
        await row.update(values, { transaction });
      } else {
        // a class that answers on the question paper does so in a new paper too (step 74)
        await ExamPaper.create({
          ...values, answer_on_paper: values.paper_mode !== 'oral' && onPaper,
          exam_id: exam.id, class_group_id: classGroupId, subject_id: p.subjectId,
        }, { transaction });
      }
    }

    if (markers.length) await writeAppointments(campusId, markers, userId, transaction);
  });
  if (exam.status === 'scheduled') tell('dateSheet', exam.id, { onlyWaiting: true }); // messages not sent yet: the new dates
  return getExam(campusId, examId);
};

// Copy one class's papers (subjects, dates, times, marks) to other classes that have none.
// `markers` = who enters the marks in the target classes' sections (as on the date sheet);
// `requireMarkers` (the campus page): a copied paper with nobody in a section = 422, nothing copied.
const copyClassPapers = async (campusId, examId, fromClassGroupId, toClassGroupIds, { markers = [], requireMarkers = false, userId = null } = {}) => {
  const exam = await findExam(campusId, examId);
  const source = await ExamPaper.findAll({ where: { exam_id: exam.id, class_group_id: fromClassGroupId } });
  if (!source.length) throw new ApiError(422, 'That class has no papers to copy');
  const targets = [];
  for (const cg of [...new Set(toClassGroupIds)]) {
    if (cg === fromClassGroupId) continue;
    const has = await ExamPaper.count({ where: { exam_id: exam.id, class_group_id: cg } });
    if (has) continue;
    const cls = await ClassGroup.findOne({
      where: { id: cg, campus_id: campusId, session_id: exam.session_id },
      include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }],
      order: [[{ model: Section, as: 'sections' }, 'name', 'ASC']],
    });
    if (cls) targets.push(cls);
  }
  const subjectIds = [...new Set(source.map((p) => p.subject_id))];
  const sectionIds = new Set(targets.flatMap((c) => c.sections.map((x) => x.id)));
  if (markers.some((m) => !sectionIds.has(m.sectionId))) throw new ApiError(422, 'Who enters the marks: a section is not in the classes copied to');
  if (markers.some((m) => !subjectIds.includes(m.subjectId))) throw new ApiError(422, 'Who enters the marks: that paper is not copied');
  const { checkAppointments, writeAppointments } = require('./subjectPapers.service');
  await checkAppointments(campusId, exam.session_id, markers);
  if (requireMarkers && targets.length) {
    const gaps = await markerGaps({
      campusId, sessionId: exam.session_id, subjectIds, markers,
      classes: targets.map((c) => ({ id: c.id, name: c.name, sections: c.sections })), prefix: (c) => `${c.name}: `,
    });
    if (gaps.length) throw gapError(gaps);
  }
  await sequelize.transaction(async (transaction) => {
    for (const cls of targets) {
      const onPaper = await onPaperDefault(exam, cls.id, { transaction });
      await ExamPaper.bulkCreate(source.map((p) => ({
        exam_id: exam.id, class_group_id: cls.id, subject_id: p.subject_id, paper_date: p.paper_date, start_time: p.start_time,
        duration_minutes: p.duration_minutes, total_marks: p.total_marks, obj_marks: p.obj_marks,
        attendance_marks: p.attendance_marks, performance_marks: p.performance_marks, paper_mode: p.paper_mode, pass_marks: p.pass_marks, pass_percent: p.pass_percent,
        // the class copied TO decides (the small classes of the last exam), not the class copied from
        answer_on_paper: p.paper_mode !== 'oral' && onPaper,
      })), { transaction });
    }
    if (markers.length) await writeAppointments(campusId, markers, userId, transaction);
  });
  return { copied: targets.length, exam: await getExam(campusId, examId) };
};

// ── Candidates and roll numbers ──────────────────────────────────────────────

// Students of the exam's classes (active enrollments), with their roll numbers.
const listCandidates = async (campusId, examId, { classGroupId, sectionId } = {}) => {
  const exam = await findExam(campusId, examId);
  const classIds = (await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true }))
    .map((r) => r.class_group_id);
  const where = { campus_id: campusId, session_id: exam.session_id, status: STUDIED_SESSION, class_group_id: classIds };
  if (classGroupId) where.class_group_id = classIds.includes(classGroupId) ? classGroupId : -1;
  if (sectionId) where.section_id = sectionId;
  const ex = await exclusionsOf(exam.id);
  const everyone = await Enrollment.findAll({
    where,
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'date_of_birth', 'address', 'photo_url'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
    order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], [{ model: Section, as: 'section' }, 'name', 'ASC'], ['class_no', 'ASC']],
  });
  // students left out of the exam (step 38) get no roll number / admit card / seat
  const enrollments = keepIn(everyone, ex);
  const [candidates, seats] = await Promise.all([
    ExamCandidate.findAll({ where: { exam_id: exam.id, enrollment_id: enrollments.map((e) => e.id) } }),
    ExamSeat.findAll({ where: { exam_id: exam.id, plan_day: 'all' }, include: [{ model: ExamRoom, as: 'room', attributes: ['id', 'name', 'seats_per_desk'] }] }), // the whole-exam plan (step 45)
  ]);
  const byEnrollment = new Map(candidates.map((c) => [c.enrollment_id, c]));
  // the sitting plan (step 38): "Room 3 · Row 2, Desk 4 (B)" for the admit card
  const seatOf = new Map(seats.map((s) => [s.enrollment_id, {
    roomId: s.room_id, room: s.room?.name, row: s.row_no, col: s.col_no, seat: s.seat_no,
    label: `${s.room?.name} · Row ${s.row_no}, Desk ${s.col_no}${s.room?.seats_per_desk > 1 ? ` (${'ABC'[s.seat_no - 1]})` : ''}`,
  }]));
  return {
    exam: examDto(exam),
    excluded: everyone.length - enrollments.length,
    candidates: enrollments.map((e) => ({
      enrollmentId: e.id,
      classNo: e.class_no,
      classGroupId: e.class_group_id,
      className: e.classGroup?.name,
      level: e.classGroup?.level ?? null,
      sectionId: e.section_id,
      sectionName: e.section?.name,
      student: {
        id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name,
        grNo: e.student?.gr_no, dateOfBirth: day(e.student?.date_of_birth), address: e.student?.address ?? null,
        photoUrl: e.student?.photo_url ?? null,
      },
      rollNo: byEnrollment.get(e.id)?.roll_no ?? null,
      seat: seatOf.get(e.id) ?? null,
    })),
  };
};

// Roll numbers, for all classes or one class (classGroupId):
//   running   prefix + one running number from `start`, in class order (class, section, class no.)
//   classwise each class numbered on its own: the class number in front (class 3: 301, 302 ...;
//             class 10: 1001 ...), so numbers never clash between classes
//   grno      the student's GR number
// Students who already have one keep it unless `overwrite`.
// academicLevel (primary, middle, ...) = only the classes of that level.
// A school exam (both campuses): roll numbers already given by the other campuses' exams.
const siblingRollNumbers = async (exam) => {
  if (!exam.school_exam_id) return new Set();
  const others = (await Exam.findAll({ where: { school_exam_id: exam.school_exam_id }, attributes: ['id'] })).map((o) => o.id).filter((x) => x !== exam.id);
  if (!others.length) return new Set();
  const rows = await ExamCandidate.findAll({ where: { exam_id: others }, attributes: ['roll_no'], raw: true });
  return new Set(rows.map((r) => r.roll_no).filter(Boolean));
};

const generateRollNumbers = async (campusId, examId, { overwrite = false, start = 1001, mode = 'running', classGroupId = null, academicLevel = null } = {}) => {
  const exam = await findExam(campusId, examId);
  const { candidates: all } = await listCandidates(campusId, examId);
  if (!all.length) throw new ApiError(422, 'No students in the exam\'s classes (add the date sheet first)');
  let levelIds = null;
  if (academicLevel && !classGroupId) {
    levelIds = new Set((await ClassGroup.findAll({ where: { campus_id: campusId, session_id: exam.session_id, academic_level: academicLevel }, attributes: ['id'] })).map((c) => c.id));
  }
  const scope = classGroupId ? all.filter((c) => c.classGroupId === classGroupId)
    : levelIds ? all.filter((c) => levelIds.has(c.classGroupId)) : all;
  if (!scope.length) throw new ApiError(422, levelIds ? 'No students in the classes of that level' : 'No students in that class');
  const prefix = exam.roll_prefix ?? '';
  const inScope = new Set(scope.map((c) => c.enrollmentId));
  // numbers used outside the scope (and inside it when they are kept)
  const taken = new Set([...await siblingRollNumbers(exam), ...all.filter((c) => c.rollNo && (!inScope.has(c.enrollmentId) || !overwrite)).map((c) => c.rollNo)]);
  // numbers still held by students left out of the exam (kept in case they are brought back)
  const listed = new Set(all.map((c) => c.enrollmentId));
  for (const c of await ExamCandidate.findAll({ where: { exam_id: exam.id }, attributes: ['enrollment_id', 'roll_no'], raw: true })) {
    if (c.roll_no && !listed.has(c.enrollment_id)) taken.add(c.roll_no);
  }
  // The class's own number (class "3" -> 3...), else its level for named classes (Nursery, Prep).
  const levelOf = new Map((await ClassGroup.findAll({ where: { id: [...new Set(scope.map((c) => c.classGroupId))] }, attributes: ['id', 'name', 'level'] }))
    .map((c) => [c.id, /^\s*\d+\s*$/.test(c.name) ? Number(c.name) : c.level]));
  const biggestClass = Math.max(...[...new Set(scope.map((c) => c.classGroupId))].map((id) => scope.filter((c) => c.classGroupId === id).length));
  const width = Math.max(2, String(biggestClass).length);
  const counters = new Map();
  let n = Number(start) || 1001;
  const next = (c) => {
    if (mode === 'grno') return String(c.student.grNo ?? '').trim() || null;
    if (mode === 'classwise') {
      const k = c.classGroupId;
      const i = (counters.get(k) ?? 0) + 1;
      counters.set(k, i);
      return `${prefix}${levelOf.get(k) ?? ''}${String(i).padStart(width, '0')}`;
    }
    const r = `${prefix}${n}`;
    n += 1;
    return r;
  };
  let made = 0;
  const clashes = [];
  await sequelize.transaction(async (transaction) => {
    if (overwrite) await ExamCandidate.update({ roll_no: null }, { where: { exam_id: exam.id, enrollment_id: [...inScope] }, transaction });
    for (const c of scope) {
      if (c.rollNo && !overwrite) continue;
      let roll = next(c);
      if (!roll) continue;
      if (taken.has(roll)) {
        if (mode !== 'running') { clashes.push(`${c.student.fullName} (${roll})`); continue; }
        while (taken.has(roll)) roll = next(c);
      }
      taken.add(roll);
      const [row] = await ExamCandidate.findOrCreate({ where: { exam_id: exam.id, enrollment_id: c.enrollmentId }, defaults: { roll_no: roll }, transaction });
      if (row.roll_no !== roll) await row.update({ roll_no: roll }, { transaction });
      made += 1;
    }
  });
  return { made, clashes };
};

const setRollNumber = async (campusId, examId, enrollmentId, rollNo) => {
  const exam = await findExam(campusId, examId);
  const value = rollNo?.trim() || null;
  if (value) {
    const clash = await ExamCandidate.findOne({ where: { exam_id: exam.id, roll_no: value, enrollment_id: { [Op.ne]: enrollmentId } } });
    if (clash) throw new ApiError(409, `Roll number ${value} is already given to another student`);
    if ((await siblingRollNumbers(exam)).has(value)) throw new ApiError(409, `Roll number ${value} is already given at the other campus (school exam)`);
  }
  const enrollment = await Enrollment.findOne({ where: { id: enrollmentId, campus_id: campusId, session_id: exam.session_id } });
  if (!enrollment) throw new ApiError(404, 'Student not found in this exam\'s session');
  if (value && (await exclusionsOf(exam.id)).isOut(enrollment)) throw new ApiError(409, 'This student is left out of the exam: bring them back first');
  const [row] = await ExamCandidate.findOrCreate({ where: { exam_id: exam.id, enrollment_id: enrollmentId } });
  await row.update({ roll_no: value });
  return { enrollmentId, rollNo: value };
};

module.exports = {
  policyOf,
  examDto, paperDto, paperOrder, listExams, getExam, createExam, updateExam, setStatus, deleteExam,
  awardListCompletion, saveClassPapers, copyClassPapers, markerGaps, listCandidates, generateRollNumbers, setRollNumber,
};
