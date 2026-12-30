const { sequelize, SchoolExam, Exam, ExamCandidate, Campus } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const {
  createExam, updateExam, setStatus, getExam, saveClassPapers, markerGaps, listCandidates,
} = require('./exams.service');
const { classResults, gazette, summarise } = require('./results.service');

// School exams: ONE examination for both campuses. A school exam links one exam per campus
// (exams.school_exam_id); everything here acts on every linked exam through the normal exam
// services, so each campus's own exam (marks, award lists, its own results / gazette, which the
// Campus Admin sees) keeps working as before.

const round2 = (n) => Math.round(n * 100) / 100;

const loadSchool = async (id) => {
  const school = await SchoolExam.findByPk(id, {
    include: [{ model: Exam, as: 'exams', include: [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }] }],
  });
  if (!school) throw new ApiError(404, 'School exam not found');
  school.exams.sort((a, b) => a.campus_id - b.campus_id);
  return school;
};

const dto = (school) => {
  const statuses = [...new Set(school.exams.map((e) => e.status))];
  const first = school.exams[0];
  return {
    id: school.id,
    sessionId: school.session_id,
    name: school.name,
    status: statuses.length === 1 ? statuses[0] : 'mixed',
    kind: first?.kind ?? null,
    startDate: first?.start_date ?? null,
    endDate: first?.end_date ?? null,
    passPercent: first ? Number(first.pass_percent) : null,
    passPolicy: first?.pass_policy ?? 'paper',
    resultDeclareOn: first?.result_declare_on ?? null,
    instructions: first?.instructions ?? null,
    datesheetRules: first?.datesheet_rules ?? null,
    rollPrefix: first?.roll_prefix ?? null,
    exams: school.exams.map((e) => ({
      examId: e.id, campusId: e.campus_id, campusName: e.campus?.name ?? null, name: e.name, status: e.status,
    })),
  };
};

const listSchoolExams = async ({ sessionId }) => {
  const rows = await SchoolExam.findAll({
    where: { session_id: sessionId },
    include: [{ model: Exam, as: 'exams', include: [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }] }],
    order: [['createdAt', 'DESC']],
  });
  for (const r of rows) r.exams.sort((a, b) => a.campus_id - b.campus_id);
  // campus exams of the session that are not in a school exam yet (can be turned into one)
  const single = await Exam.findAll({
    where: { session_id: sessionId, school_exam_id: null },
    include: [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }],
    order: [['createdAt', 'DESC']],
  });
  return {
    schoolExams: rows.map(dto),
    campusExams: single.map((e) => ({ examId: e.id, campusId: e.campus_id, campusName: e.campus?.name ?? null, name: e.name, status: e.status })),
  };
};

const FIELDS = ['name', 'kind', 'startDate', 'endDate', 'passPercent', 'passPolicy', 'resultDeclareOn', 'gradeScale', 'instructions', 'datesheetRules', 'rollPrefix'];
const pick = (data) => Object.fromEntries(FIELDS.filter((k) => data[k] !== undefined).map((k) => [k, data[k]]));

// A new school exam: an exam on every chosen campus (default: all), or start from an existing campus
// exam (fromExamId: it is linked as it is; the other campuses get a copy of its settings).
const createSchoolExam = async (userId, data) => {
  let from = null;
  if (data.fromExamId) {
    from = await Exam.findByPk(data.fromExamId);
    if (!from || from.session_id !== data.sessionId) throw new ApiError(404, 'Exam not found in this session');
    if (from.school_exam_id) throw new ApiError(409, 'That exam is already part of a school exam');
  }
  const campusIds = data.campusIds?.length
    ? data.campusIds
    : (await Campus.findAll({ attributes: ['id'], order: [['id', 'ASC']] })).map((c) => c.id);
  if (from && !campusIds.includes(from.campus_id)) campusIds.push(from.campus_id);
  if (campusIds.length < 2) throw new ApiError(422, 'Choose at least two campuses');
  const fields = from ? {
    name: data.name?.trim() || from.name, kind: from.kind, startDate: from.start_date, endDate: from.end_date,
    passPercent: Number(from.pass_percent), passPolicy: from.pass_policy, resultDeclareOn: from.result_declare_on, instructions: from.instructions, datesheetRules: from.datesheet_rules, rollPrefix: from.roll_prefix,
  } : pick(data);
  if (!fields.name?.trim()) throw new ApiError(422, 'Enter the exam name');

  const school = await SchoolExam.create({ session_id: data.sessionId, name: fields.name.trim(), created_by: userId });
  const made = [];
  try {
    for (const campusId of campusIds) {
      if (from && from.campus_id === campusId) {
        await from.update({ school_exam_id: school.id });
        continue;
      }
      const e = await createExam(campusId, userId, { sessionId: data.sessionId, ...fields });
      made.push(e.id);
      await Exam.update({ school_exam_id: school.id, ...(from ? { grade_scale: from.grade_scale } : {}) }, { where: { id: e.id } });
    }
  } catch (err) {
    // undo: the copies made so far, the link and the school row
    if (made.length) await Exam.destroy({ where: { id: made } });
    if (from) await from.update({ school_exam_id: null });
    await school.destroy();
    throw err;
  }
  return dto(await loadSchool(school.id));
};

// Runs `fn` on every linked exam; a campus that refuses is reported, the others still change.
const eachExam = async (school, fn) => {
  const problems = [];
  for (const e of school.exams) {
    try { await fn(e); } catch (err) { problems.push(`${e.campus?.name ?? `Campus ${e.campus_id}`}: ${err.message}`); }
  }
  return problems;
};

const updateSchoolExam = async (id, userId, data) => {
  const school = await loadSchool(id);
  const fields = pick(data);
  if (fields.name !== undefined) {
    if (!fields.name.trim()) throw new ApiError(422, 'Enter the exam name');
    await school.update({ name: fields.name.trim() });
  }
  const problems = await eachExam(school, (e) => updateExam(e.campus_id, e.id, userId, fields));
  return { schoolExam: dto(await loadSchool(id)), problems };
};

const setSchoolStatus = async (id, userId, status, { force = false } = {}) => {
  const school = await loadSchool(id);
  const problems = await eachExam(school, (e) => setStatus(e.campus_id, e.id, userId, status, { force }));
  // no campus could change: an error, not "Status changed, except ..."
  if (problems.length && problems.length === school.exams.length) throw new ApiError(409, problems.join(' · '));
  return { schoolExam: dto(await loadSchool(id)), problems };
};

// Separate the campuses again: the school exam goes, each campus keeps its exam as it is.
const unlinkSchoolExam = async (id) => {
  const school = await loadSchool(id);
  await sequelize.transaction(async (transaction) => {
    await Exam.update({ school_exam_id: null }, { where: { school_exam_id: school.id }, transaction });
    await school.destroy({ transaction });
  });
  return { id };
};

// The classes of every linked exam grouped by class LEVEL, with each class's papers.
const schoolLevels = async (id) => {
  const school = await loadSchool(id);
  const levels = new Map();
  let allSubjects = [];
  const staffByCampus = {};
  for (const e of school.exams) {
    const full = await getExam(e.campus_id, e.id);
    if (!allSubjects.length) allSubjects = full.allSubjects;
    staffByCampus[e.campus_id] = full.staff;
    for (const c of full.classes) {
      const l = levels.get(c.level) ?? { level: c.level, classes: [] };
      l.classes.push({
        campusId: e.campus_id, campusName: e.campus?.name ?? null, examId: e.id, examStatus: e.status,
        classGroupId: c.id, name: c.name, sections: c.sections, timetableSubjects: c.timetableSubjects, papers: c.papers, markers: c.markers,
      });
      levels.set(c.level, l);
    }
  }
  return { schoolExam: dto(school), allSubjects, staffByCampus, levels: [...levels.values()].sort((a, b) => a.level - b.level) };
};

// One date sheet for a class level: saved for that class on every campus (replaces each class's
// list, like the campus date sheet; a paper with marks / files cannot be removed). `markers` = who
// enters the marks per section (sections belong to one campus, so each goes to its class). Every
// paper needs someone in every section on every campus, checked for ALL campuses before anything
// is saved (422 naming campus, class, paper and sections).
const saveLevelPapers = async (id, level, papers, { markers = [], userId = null } = {}) => {
  const school = await loadSchool(id);
  const problems = [];
  let classes = 0;
  const jobs = [];
  for (const e of school.exams) {
    const full = await getExam(e.campus_id, e.id);
    for (const c of full.classes.filter((x) => x.level === level)) {
      const sectionIds = new Set(c.sections.map((x) => x.id));
      jobs.push({ e, c, markers: markers.filter((m) => sectionIds.has(m.sectionId)) });
    }
  }
  if (!jobs.length) throw new ApiError(404, 'No class of that level on the campuses');
  const covered = new Set(jobs.flatMap((j) => j.markers.map((m) => m.sectionId)));
  if (markers.some((m) => !covered.has(m.sectionId))) throw new ApiError(422, 'Who enters the marks: a section is not in this class level');
  const subjectIds = [...new Set(papers.map((p) => p.subjectId))];
  const gaps = [];
  for (const j of jobs) {
    gaps.push(...await markerGaps({
      campusId: j.e.campus_id, sessionId: j.e.session_id, subjectIds, markers: j.markers,
      classes: [{ id: j.c.id, name: j.c.name, sections: j.c.sections }], prefix: (c) => `${j.e.campus?.name ?? 'Campus'} ${c.name}: `,
    }));
  }
  if (gaps.length) throw new ApiError(422, `Choose who enters the marks: ${gaps.join('; ')}`);
  for (const j of jobs) {
    try {
      await saveClassPapers(j.e.campus_id, j.e.id, j.c.id, papers, { markers: j.markers, requireMarkers: true, userId });
      classes += 1;
    } catch (err) { problems.push(`${j.e.campus?.name}: ${j.c.name}: ${err.message}`); }
  }
  return { classes, problems };
};

// Every candidate of every linked exam (campus, class level), in class order, campus by campus.
const allCandidates = async (school) => {
  const out = [];
  for (const e of school.exams) {
    const { candidates } = await listCandidates(e.campus_id, e.id);
    const full = await getExam(e.campus_id, e.id);
    const levelOf = new Map(full.classes.map((c) => [c.id, c.level]));
    for (const c of candidates) out.push({ ...c, examId: e.id, campusId: e.campus_id, campusName: e.campus?.name ?? null, level: levelOf.get(c.classGroupId) ?? 0 });
  }
  return out.sort((a, b) => a.level - b.level || a.campusId - b.campusId);
};

const schoolCandidates = async (id) => {
  const school = await loadSchool(id);
  return { schoolExam: dto(school), candidates: await allCandidates(school) };
};

// Roll numbers across the campuses: never the same number twice in the school exam.
//   classwise  prefix + class number + running number per class LEVEL (both campuses share it)
//   running    prefix + one running number from `start`, level by level, campus by campus
//   grno       the GR No.
// level = only that class level; overwrite = number again (else only the missing ones).
const schoolRollNumbers = async (id, { mode = 'classwise', start = 1001, overwrite = false, level = null } = {}) => {
  const school = await loadSchool(id);
  const all = await allCandidates(school);
  if (!all.length) throw new ApiError(422, 'No students in the exam\'s classes (add the date sheet first)');
  const scope = level !== null && level !== undefined ? all.filter((c) => c.level === level) : all;
  if (!scope.length) throw new ApiError(422, 'No students in the classes of that level');
  const prefix = school.exams[0]?.roll_prefix ?? '';
  const key = (c) => `${c.examId}-${c.enrollmentId}`;
  const inScope = new Set(scope.map(key));
  const taken = new Set(all.filter((c) => c.rollNo && (!inScope.has(key(c)) || !overwrite)).map((c) => c.rollNo));
  const classNo = (c) => (/^\s*\d+\s*$/.test(c.className ?? '') ? Number(c.className) : c.level);
  const perLevel = new Map();
  for (const c of scope) perLevel.set(c.level, (perLevel.get(c.level) ?? 0) + 1);
  const width = Math.max(2, String(Math.max(...perLevel.values())).length);
  const counters = new Map();
  let n = Number(start) || 1001;
  const next = (c) => {
    if (mode === 'grno') return String(c.student?.grNo ?? '').trim() || null;
    if (mode === 'classwise') {
      const i = (counters.get(c.level) ?? 0) + 1;
      counters.set(c.level, i);
      return `${prefix}${classNo(c)}${String(i).padStart(width, '0')}`;
    }
    const r = `${prefix}${n}`;
    n += 1;
    return r;
  };
  let made = 0;
  const clashes = [];
  await sequelize.transaction(async (transaction) => {
    if (overwrite) {
      for (const e of school.exams) {
        const ids = scope.filter((c) => c.examId === e.id).map((c) => c.enrollmentId);
        if (ids.length) await ExamCandidate.update({ roll_no: null }, { where: { exam_id: e.id, enrollment_id: ids }, transaction });
      }
    }
    for (const c of scope) {
      if (c.rollNo && !overwrite) continue;
      let roll = next(c);
      if (!roll) continue;
      if (taken.has(roll)) {
        if (mode === 'grno') { clashes.push(`${c.student?.fullName} (${roll})`); continue; }
        while (taken.has(roll)) roll = next(c);
      }
      taken.add(roll);
      const [row] = await ExamCandidate.findOrCreate({ where: { exam_id: c.examId, enrollment_id: c.enrollmentId }, defaults: { roll_no: roll }, transaction });
      if (row.roll_no !== roll) await row.update({ roll_no: roll }, { transaction });
      made += 1;
    }
  });
  return { made, clashes };
};

// School positions of passed students by percentage, then marks: dense ranking (1, 2, 2, 3), like
// the campus positions (client, 29 Dec 2026).
const rankSchool = (rows) => {
  const passed = rows.filter((r) => r.result === 'pass').sort((a, b) => b.percent - a.percent || b.obtained - a.obtained);
  passed.forEach((r, i) => {
    const prev = passed[i - 1];
    const same = prev && prev.percent === r.percent && prev.obtained === r.obtained;
    r.schoolPosition = same ? prev.schoolPosition : (prev?.schoolPosition ?? 0) + 1;
  });
};

// Results of one class level on every campus together: each student with the campus, class and
// section positions, plus the school position (both campuses).
const schoolLevelResults = async (id, level) => {
  const school = await loadSchool(id);
  const rows = [];
  const classes = [];
  for (const e of school.exams) {
    const full = await getExam(e.campus_id, e.id);
    for (const c of full.classes.filter((x) => x.level === level && x.papers.length)) {
      const data = await classResults(e, c.id);
      classes.push({ campusId: e.campus_id, campusName: e.campus?.name ?? null, classInfo: data.classInfo, papers: data.papers.map((p) => ({ subject: p.subject, totalMarks: p.totalMarks })) });
      for (const r of data.rows) {
        rows.push({
          campusId: e.campus_id, campusName: e.campus?.name ?? null, className: data.classInfo.name,
          enrollmentId: r.enrollmentId, rollNo: r.rollNo, sectionName: r.sectionName, student: r.student,
          obtained: r.obtained, max: r.max, percent: r.percent, grade: r.grade, result: r.result,
          sectionPosition: r.sectionPosition, classPosition: r.classPosition, schoolPosition: null,
        });
      }
    }
  }
  rankSchool(rows);
  rows.sort((a, b) => (a.schoolPosition ?? 1e9) - (b.schoolPosition ?? 1e9) || b.percent - a.percent);
  return { schoolExam: dto(school), level, classes, summary: summarise(rows.map((r) => ({ ...r, classPosition: r.schoolPosition }))), rows };
};

// The school gazette: every class level, each campus's summary, the combined summary and the
// school toppers (positions over both campuses).
const schoolGazette = async (id) => {
  const school = await loadSchool(id);
  const levels = new Map();
  for (const e of school.exams) {
    const g = await gazette(e.campus_id, e.id);
    for (const c of g.classes) {
      const lv = c.classInfo.level ?? 0;
      const l = levels.get(lv) ?? { level: lv, campuses: [], rows: [] };
      l.campuses.push({ campusId: e.campus_id, campusName: e.campus?.name ?? null, className: c.classInfo.name, summary: c.summary });
      for (const r of c.rows) l.rows.push({ ...r, campusName: e.campus?.name ?? null, className: c.classInfo.name });
      levels.set(lv, l);
    }
  }
  const out = [...levels.values()].sort((a, b) => a.level - b.level).map((l) => {
    rankSchool(l.rows);
    const done = l.rows.filter((r) => r.result !== 'pending');
    const passed = done.filter((r) => r.result === 'pass').length;
    return {
      level: l.level,
      campuses: l.campuses,
      combined: {
        students: l.rows.length, pending: l.rows.length - done.length, passed, failed: done.length - passed,
        passPercent: done.length ? round2((passed / done.length) * 100) : null,
        average: done.length ? round2(done.reduce((s, r) => s + r.percent, 0) / done.length) : null,
      },
      toppers: l.rows.filter((r) => r.schoolPosition && r.schoolPosition <= 3).sort((a, b) => a.schoolPosition - b.schoolPosition)
        .map((r) => ({ name: r.student?.fullName, campusName: r.campusName, className: r.className, sectionName: r.sectionName, percent: r.percent, position: r.schoolPosition })),
    };
  });
  const all = out.reduce((t, l) => ({
    students: t.students + l.combined.students, passed: t.passed + l.combined.passed, failed: t.failed + l.combined.failed, pending: t.pending + l.combined.pending,
  }), { students: 0, passed: 0, failed: 0, pending: 0 });
  const doneAll = all.passed + all.failed;
  return { schoolExam: dto(school), totals: { ...all, passPercent: doneAll ? round2((all.passed / doneAll) * 100) : null }, levels: out };
};

module.exports = {
  listSchoolExams, createSchoolExam, updateSchoolExam, setSchoolStatus, unlinkSchoolExam,
  schoolLevels, saveLevelPapers, schoolCandidates, schoolRollNumbers, schoolLevelResults, schoolGazette,
};
