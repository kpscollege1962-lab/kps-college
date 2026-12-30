const {
  sequelize, Exam, AcademicSession, ExamPaper, ExamAwardList, ExamMark, ExamCandidate, ClassGroup, Section, Subject, Enrollment, Student,
  StudentContact,
} = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const ApiError = require('../../../utils/ApiError');
const {
  num, round2, scaleOf, gradeFor, passMarksOf, partsOf, subjectTeachers, findExam,
} = require('../utils/examRules');
const { examDto, policyOf } = require('./exams.service');
const { isMyFormMasterClass } = require('../../teacher/utils/formMaster');

const { localToday } = require('../../rota/utils/localDate');
const { registersOn, examAttendanceOf } = require('../utils/registerAttendance');
const { exclusionsOf, keepIn } = require('../utils/exclusions');

const day = (d) => (d ? String(d).slice(0, 10) : null);
// a timestamp as the local calendar day (toISOString would give yesterday before 5 AM here)
const localDay = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// The DMC remark (Dec 2026, user: "one remark like Outstanding, Good… based on the DMC result";
// always automatic, never typed). 28 Dec 2026 (client): the remark follows the OVERALL MARKS %,
// not the grade: the remark of the band the % falls in on the exam's grade scale (A1 Outstanding …
// F Fail, editable with the scale), so a student who failed one paper with 78% still reads "Very
// good". One exam = this exam's %; several exams counted (added / weighted) = the overall %.
// No % yet (marks missing) = none.
const DEFAULT_REMARKS = ['Outstanding', 'Excellent', 'Very good', 'Good', 'Fair', 'Satisfactory'];
const remarkOf = (grade, scale) => {
  if (!grade) return null;
  const i = scale.findIndex((g) => g.grade === grade);
  if (i < 0) return null;
  if (scale[i].remark) return scale[i].remark;
  return i === scale.length - 1 ? 'Fail' : DEFAULT_REMARKS[Math.min(i, DEFAULT_REMARKS.length - 1)];
};
const remarkForPercent = (percent, scale) => (percent === null || percent === undefined ? null : remarkOf(gradeFor(percent, scale)?.grade, scale));
// rows of classResults: the remark from the OVERALL result when several exams count
const overallRemarks = (rows, sheet) => {
  if (sheet.policy.mode === 'this') return rows;
  return rows.map((r) => ({ ...r, remarks: sheet.cards[r.enrollmentId]?.overall?.remark ?? null }));
};

// Pass policy of an exam (step 64): 'paper' = single paper policy (every counted paper passed, the
// default), 'aggregate' = aggregate marks policy (the total % reaches the exam's pass %; a failed
// paper is still shown failed, but alone does not fail the student).
const passPolicyOf = (exam) => (exam.pass_policy === 'aggregate' ? 'aggregate' : 'paper');

// Positions of the PASSED students by percentage, then marks obtained. Dense ranking (client,
// 29 Dec 2026: "where is 3rd position"): students level on % and marks share a position and the
// next student takes the NEXT one (1, 2, 2, 3), so no position is skipped.
const rank = (rows, field) => {
  const passed = rows.filter((r) => r.result === 'pass').sort((a, b) => b.percent - a.percent || b.obtained - a.obtained);
  let prev = null;
  let pos = 0;
  passed.forEach((r) => {
    const same = prev && prev.percent === r.percent && prev.obtained === r.obtained;
    if (!same) pos += 1;
    r[field] = pos;
    prev = r;
  });
};

// The result of every student of a class (all sections) in an exam.
//   result: pass | fail | pending (some marks not entered)
//   Absent = 0 marks and fails the paper; Exempt = left out of the student's total.
//   Pass = every counted paper passed. Positions: passed students only, in section and class.
const classResults = async (exam, classGroupId) => {
  const scale = scaleOf(exam);
  const aggregate = passPolicyOf(exam) === 'aggregate';
  const passPercent = num(exam.pass_percent);
  const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: exam.campus_id, session_id: exam.session_id }, attributes: ['id', 'name', 'level'] });
  if (!cls) throw new ApiError(404, 'Class not found in this exam\'s session');
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id, class_group_id: classGroupId },
    include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }],
    order: [['paper_date', 'ASC'], ['start_time', 'ASC'], ['id', 'ASC']],
  });
  // students left out of the exam (step 38) have no result, position or class strength
  const enrollments = keepIn(await Enrollment.findAll({
    where: { campus_id: exam.campus_id, session_id: exam.session_id, class_group_id: classGroupId, status: STUDIED_SESSION },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'date_of_birth', 'photo_url', 'address'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
    order: [[{ model: Section, as: 'section' }, 'name', 'ASC'], ['class_no', 'ASC']],
  }), await exclusionsOf(exam.id));
  const ids = enrollments.map((e) => e.id);
  const [marks, candidates, lists] = await Promise.all([
    papers.length && ids.length ? ExamMark.findAll({ where: { exam_paper_id: papers.map((p) => p.id), enrollment_id: ids } }) : [],
    ids.length ? ExamCandidate.findAll({ where: { exam_id: exam.id, enrollment_id: ids } }) : [],
    papers.length ? ExamAwardList.findAll({ where: { exam_paper_id: papers.map((p) => p.id) }, raw: true }) : [],
  ]);
  const markOf = new Map(marks.map((m) => [`${m.exam_paper_id}-${m.enrollment_id}`, m]));
  const candOf = new Map(candidates.map((c) => [c.enrollment_id, c]));
  const listOf = new Map(lists.map((l) => [`${l.exam_paper_id}-${l.section_id}`, l.status]));

  const paperInfo = papers.map((p) => ({
    id: p.id, subjectId: p.subject_id, subject: p.subject?.name, date: day(p.paper_date),
    totalMarks: num(p.total_marks), passMarks: passMarksOf(p, exam),
    // an ORAL paper (date sheet "Oral": General Viva, Nazira…) is all Oral; a written one is
    // Subjective (written) unless the date sheet gives it an Objective / Oral part (30 Dec 2026,
    // client: oral papers printed in the written column of the DMC)
    // weightage (step 65): attendance / class performance marks inside the total; Oral / Written
    // are the paper part (the rest)
    oral: p.paper_mode === 'oral',
    weighted: partsOf(p).weighted,
    objTotal: p.paper_mode === 'oral' ? partsOf(p).core : partsOf(p).obj,
    subjTotal: p.paper_mode === 'oral' ? 0 : partsOf(p).subj,
    attTotal: partsOf(p).att,
    perfTotal: partsOf(p).perf,
  }));

  const rows = enrollments.map((e) => {
    let obtained = 0;
    let max = 0;
    let pending = false;
    let failed = 0;
    const subjects = paperInfo.map((p) => {
      const m = markOf.get(`${p.id}-${e.id}`);
      const attendance = m?.attendance ?? null;
      const value = m ? num(m.marks) : null;
      const present = m && attendance === 'present';
      const attMarks = present && p.attTotal > 0 ? num(m.attendance_obtained) : null;
      const perfMarks = present && p.perfTotal > 0 ? num(m.performance_obtained) : null;
      // the paper part alone (without attendance / class performance)
      const stored = present ? [num(m.obj_obtained), num(m.subj_obtained)].filter((x) => x !== null) : [];
      const core = !present ? null : !p.weighted ? value
        : stored.length ? round2(stored.reduce((a, b) => a + b, 0)) : value === null ? null : round2(value - (attMarks ?? 0) - (perfMarks ?? 0));
      const out = {
        paperId: p.id, subjectId: p.subjectId, subject: p.subject, totalMarks: p.totalMarks, passMarks: p.passMarks, attendance, marks: value, grade: null, passed: null,
        answerSheetUrl: m?.answer_sheet_url ?? null,
        extraSheetFiles: (m?.extra_sheet_files ?? []).map((f) => ({ url: f.url, name: f.name })),
        // marks sheet: Objective / Oral and Subjective parts (total and obtained) and the subject %
        objTotal: p.objTotal, subjTotal: p.subjTotal, attTotal: p.attTotal, perfTotal: p.perfTotal,
        // a one-part paper (or marks entered before step 32): the whole mark is that part
        // (an oral paper's mark is stored in either part column: the whole mark is Oral)
        objMarks: present ? (p.subjTotal === 0 ? core : p.objTotal === 0 ? null : num(m.obj_obtained)) : null,
        subjMarks: present ? (p.objTotal === 0 ? core : p.subjTotal === 0 ? null : num(m.subj_obtained)) : null,
        attMarks, perfMarks,
        percent: null,
      };
      if (attendance === 'exempt') return out;
      max += p.totalMarks;
      if (attendance === 'absent') {
        out.passed = false;
        out.grade = scale[scale.length - 1].grade;
        failed += 1;
        return out;
      }
      if (value === null) { pending = true; return out; }
      obtained += value;
      out.percent = p.totalMarks > 0 ? round2((value / p.totalMarks) * 100) : null;
      out.passed = value >= p.passMarks;
      out.grade = gradeFor(round2((value / p.totalMarks) * 100), scale)?.grade ?? null;
      if (!out.passed) failed += 1;
      return out;
    });
    const percent = max > 0 ? round2((obtained / max) * 100) : 0;
    const result = pending ? 'pending'
      : aggregate ? (percent >= passPercent ? 'pass' : 'fail')
        : failed > 0 ? 'fail' : 'pass';
    const counted = subjects.filter((x) => x.attendance !== 'exempt');
    const add = (f) => round2(counted.reduce((a, x) => a + (x[f] ?? 0), 0));
    const grade = pending ? null : result === 'fail' ? scale[scale.length - 1] : gradeFor(percent, scale);
    return {
      enrollmentId: e.id,
      classNo: e.class_no,
      sectionId: e.section_id,
      sectionName: e.section?.name,
      rollNo: candOf.get(e.id)?.roll_no ?? null,
      remarks: pending ? null : remarkForPercent(percent, scale),
      student: {
        id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name,
        grNo: e.student?.gr_no, dateOfBirth: day(e.student?.date_of_birth), photoUrl: e.student?.photo_url ?? null, address: e.student?.address ?? null,
      },
      subjects,
      obtained: round2(obtained),
      max,
      percent,
      objMax: add('objTotal'), subjMax: add('subjTotal'), objObtained: add('objMarks'), subjObtained: add('subjMarks'),
      attMax: add('attTotal'), perfMax: add('perfTotal'), attObtained: add('attMarks'), perfObtained: add('perfMarks'),
      grade: grade?.grade ?? null,
      gradeRemark: grade?.remark ?? null,
      failedSubjects: failed,
      result,
      sectionPosition: null,
      classPosition: null,
    };
  });
  rank(rows, 'classPosition');
  for (const sectionId of new Set(rows.map((r) => r.sectionId))) rank(rows.filter((r) => r.sectionId === sectionId), 'sectionPosition');

  const sections = [...new Map(enrollments.map((e) => [e.section_id, { id: e.section_id, name: e.section?.name }])).values()];
  return {
    classInfo: { id: cls.id, name: cls.name, level: cls.level },
    papers: paperInfo,
    sections: sections.map((s) => ({
      ...s,
      listsSubmitted: paperInfo.filter((p) => listOf.get(`${p.id}-${s.id}`) === 'submitted').length,
      listsTotal: paperInfo.length,
    })),
    rows,
  };
};

// ── The marks sheet (result card) of a class ─────────────────────────────────────
// Per student: every exam of the session shown on this exam's card (earlier PUBLISHED exams, the
// exams the overall policy counts, and this exam), each with total / obtained / % / grade / result /
// positions / class strength / attendance, and the OVERALL result by the exam's policy (step 32).
// Attendance of an exam = register days from the day after the previous exam (or the session
// start) up to the exam's end: present + late out of the days marked.
const attendanceBetween = async (exam, classGroupId, from, to) => {
  const rows = await sequelize.query(
    `SELECT r.student_id sid, SUM(r.status IN ('present','late')) p, COUNT(*) n
       FROM attendance_records r JOIN attendance_sessions a ON a.id = r.attendance_session_id
      WHERE a.campus_id = :campus AND a.session_id = :session AND a.class_group_id = :cg AND a.date > :from AND a.date <= :to
      GROUP BY r.student_id`,
    { replacements: { campus: exam.campus_id, session: exam.session_id, cg: classGroupId, from, to }, type: sequelize.QueryTypes.SELECT },
  );
  return new Map(rows.map((r) => [r.sid, { present: Number(r.p), days: Number(r.n) }]));
};

const sessionCards = async (exam, classGroupId, data) => {
  const policy = policyOf(exam);
  const scale = scaleOf(exam);
  const counted = new Set(policy.mode === 'this' ? [exam.id] : policy.exams.map((x) => x.examId));
  const when = (e) => `${day(e.start_date) ?? '9999-12-31'}-${String(e.id).padStart(9, '0')}`;
  const all = (await Exam.findAll({ where: { campus_id: exam.campus_id, session_id: exam.session_id } }))
    .sort((a, b) => when(a).localeCompare(when(b)));
  const upTo = all.slice(0, all.findIndex((e) => e.id === exam.id) + 1);
  const listed = upTo.filter((e) => e.id === exam.id || e.status === 'published' || counted.has(e.id));
  const session = await AcademicSession.findByPk(exam.session_id, { attributes: ['start_date'] });

  const shown = [];
  let from = '1900-01-01';
  for (const e of listed) {
    const res = e.id === exam.id ? data : await classResults(e, classGroupId).catch(() => null);
    if (!res || !res.papers.length) continue;
    const lastPaper = res.papers.map((p) => p.date).filter(Boolean).sort().pop();
    const to = day(e.end_date) ?? lastPaper ?? localToday();
    const att = await attendanceBetween(exam, classGroupId, from, to);
    shown.push({ exam: e, res, att, byEnrollment: new Map(res.rows.map((r) => [r.enrollmentId, r])) });
    from = to;
  }

  const overallRows = data.rows.map((row) => {
    const exams = shown.map(({ exam: e, res, att, byEnrollment }) => {
      const r = byEnrollment.get(row.enrollmentId);
      const a = att.get(row.student.id) ?? { present: 0, days: 0 };
      return {
        examId: e.id, name: e.name, counted: counted.has(e.id),
        total: r?.max ?? null, obtained: r?.obtained ?? null, percent: r?.percent ?? null,
        grade: r?.grade ?? null, result: r?.result ?? 'pending',
        classPosition: r?.classPosition ?? null, sectionPosition: r?.sectionPosition ?? null,
        classStrength: res.rows.length, attendance: a,
        // the subjects of a COUNTED exam (multiple-exam DMC: a column group per exam)
        ...(counted.has(e.id) && r ? {
          subjects: r.subjects.map((x) => ({
            subjectId: x.subjectId, subject: x.subject, totalMarks: x.totalMarks, attendance: x.attendance, marks: x.marks, percent: x.percent,
            objTotal: x.objTotal, subjTotal: x.subjTotal, attTotal: x.attTotal, perfTotal: x.perfTotal,
            objMarks: x.objMarks, subjMarks: x.subjMarks, attMarks: x.attMarks, perfMarks: x.perfMarks,
          })),
          objMax: r.objMax, subjMax: r.subjMax, attMax: r.attMax, perfMax: r.perfMax,
          objObtained: r.objObtained, subjObtained: r.subjObtained, attObtained: r.attObtained, perfObtained: r.perfObtained,
        } : {}),
      };
    });
    const parts = exams.filter((x) => x.counted);
    const missing = !parts.length || parts.some((x) => x.result === 'pending' || x.total === null);
    let total; let obtained;
    if (policy.mode === 'weighted') {
      const w = (id) => policy.exams.find((x) => x.examId === id)?.weight ?? 0;
      total = round2(parts.reduce((s2, x) => s2 + w(x.examId), 0));
      obtained = round2(parts.reduce((s2, x) => s2 + ((x.percent ?? 0) * w(x.examId)) / 100, 0));
    } else {
      total = round2(parts.reduce((s2, x) => s2 + (x.total ?? 0), 0));
      obtained = round2(parts.reduce((s2, x) => s2 + (x.obtained ?? 0), 0));
    }
    const percent = total > 0 ? round2((obtained / total) * 100) : 0;
    const self = exams.find((x) => x.examId === exam.id);
    // one examination: the exam's own result; added / weighted: pass = overall % reaches the pass %
    const result = policy.mode === 'this' ? (self?.result ?? 'pending')
      : missing ? 'pending' : percent >= num(exam.pass_percent) ? 'pass' : 'fail';
    const grade = result === 'pending' ? null : result === 'fail' ? scale[scale.length - 1].grade : gradeFor(percent, scale)?.grade ?? null;
    const attendance = exams.reduce((a, x) => ({ present: a.present + x.attendance.present, days: a.days + x.attendance.days }), { present: 0, days: 0 });
    return {
      enrollmentId: row.enrollmentId, sectionId: row.sectionId, exams,
      overall: {
        total, obtained, percent, grade, remark: result === 'pending' ? null : remarkForPercent(percent, scale), result, attendance, classStrength: data.rows.length,
        classPosition: policy.mode === 'this' ? (self?.classPosition ?? null) : null,
        sectionPosition: policy.mode === 'this' ? (self?.sectionPosition ?? null) : null,
      },
    };
  });
  if (policy.mode !== 'this') {
    const flat = overallRows.map((c) => Object.assign(c.overall, { sectionId: c.sectionId }));
    rank(flat, 'classPosition');
    for (const sid of new Set(flat.map((r) => r.sectionId))) rank(flat.filter((r) => r.sectionId === sid), 'sectionPosition');
    flat.forEach((r) => { delete r.sectionId; });
  }
  return {
    policy: { ...policy, exams: policy.exams.map((x) => ({ ...x, name: all.find((e) => e.id === x.examId)?.name ?? null })) },
    // the declaration date set with the exam (step 64), else the day the results were published
    declaredOn: day(exam.result_declare_on) ?? (exam.results_published_at ? localDay(exam.results_published_at) : null),
    sessionStart: day(session?.start_date),
    cards: Object.fromEntries(overallRows.map((c) => [c.enrollmentId, { exams: c.exams, overall: c.overall }])),
  };
};

const summarise = (rows) => {
  const done = rows.filter((r) => r.result !== 'pending');
  const passed = done.filter((r) => r.result === 'pass').length;
  return {
    students: rows.length,
    pending: rows.length - done.length,
    passed,
    failed: done.length - passed,
    passPercent: done.length ? round2((passed / done.length) * 100) : null,
    average: done.length ? round2(done.reduce((s, r) => s + r.percent, 0) / done.length) : null,
    top: [...done].filter((r) => r.classPosition && r.classPosition <= 3).sort((a, b) => a.classPosition - b.classPosition)
      .map((r) => ({ enrollmentId: r.enrollmentId, name: r.student.fullName, sectionName: r.sectionName, percent: r.percent, position: r.classPosition })),
  };
};

// Office (read ExamResults) any class; a form master their own class + section.
const assertMayReadResults = async (exam, actor, classGroupId, sectionId) => {
  if (actor.readResults) return;
  if (!sectionId || !(await isMyFormMasterClass(actor.userId, exam.campus_id, classGroupId, sectionId))) {
    throw new ApiError(403, 'Only the exam office or the form master of this class can see its result');
  }
};

const getResults = async (campusId, examId, { classGroupId, sectionId }, actor) => {
  const exam = await findExam(campusId, examId);
  await assertMayReadResults(exam, actor, classGroupId, sectionId);
  const data = await classResults(exam, classGroupId);
  const sheet = await sessionCards(exam, classGroupId, data);
  const all = overallRemarks(data.rows, sheet);
  const rows = sectionId ? all.filter((r) => r.sectionId === sectionId) : all;
  const shownIds = new Set(rows.map((r) => r.enrollmentId));
  return {
    exam: examDto(exam),
    ...data,
    rows,
    // the marks sheet: per enrollment the session's exams + overall result (step 32)
    policy: sheet.policy,
    declaredOn: sheet.declaredOn,
    cards: Object.fromEntries(Object.entries(sheet.cards).filter(([id]) => shownIds.has(Number(id)))),
    summary: summarise(rows),
    // for "position x of n" on the DMC
    classSize: data.rows.length,
    sectionSizes: Object.fromEntries(data.sections.map((s) => [s.id, data.rows.filter((r) => r.sectionId === s.id).length])),
    // remarks come from the result (remarkOf), never typed
    canEditRemarks: false,
  };
};

// Typed DMC remarks are switched off (Dec 2026): the remark comes from the result (remarkOf).
// Kept so an old screen gets a clear answer.
const saveRemarks = async () => {
  throw new ApiError(409, 'DMC remarks come from the result (the remark of the grade): they are not typed');
};

// Subject-wise evaluation: per paper (and per section) the appeared / absent counts, average,
// highest, lowest, pass %, grade spread and the teachers. The exam office / readers: every class;
// a teacher (step 38, "personal evaluation"): only the papers and sections they teach.
const analysis = async (campusId, examId, { classGroupId }, actor = { readResults: true }) => {
  const exam = await findExam(campusId, examId);
  const scale = scaleOf(exam);
  const teachers = await subjectTeachers(campusId, exam.session_id);
  const own = actor.readResults ? null : (cg, sec, subj) => (teachers.get(`${cg}-${sec}-${subj}`) ?? []).some((t) => t.id === actor.staffId);
  let classIds = classGroupId
    ? [classGroupId]
    : (await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true })).map((r) => r.class_group_id);
  if (own) {
    const mine = new Set([...teachers].filter(([, staff]) => staff.some((t) => t.id === actor.staffId)).map(([key]) => Number(key.split('-')[0])));
    classIds = classIds.filter((cg) => mine.has(cg));
  }
  const classes = [];
  for (const cg of classIds) {
    const full = await classResults(exam, cg);
    // a teacher: only their papers, each with only their sections (the class line = those sections)
    const data = own ? {
      ...full,
      papers: full.papers.filter((p) => full.sections.some((s) => own(cg, s.id, p.subjectId))),
    } : full;
    if (!data.papers.length) continue;
    const statsFor = (rows, paper) => {
      const cells = rows.map((r) => r.subjects.find((s) => s.paperId === paper.id)).filter(Boolean);
      const appeared = cells.filter((c) => c.attendance === 'present' && c.marks !== null);
      const values = appeared.map((c) => c.marks);
      const passed = appeared.filter((c) => c.passed).length;
      const grades = Object.fromEntries(scale.map((g) => [g.grade, 0]));
      for (const c of appeared) if (c.grade) grades[c.grade] = (grades[c.grade] ?? 0) + 1;
      return {
        students: cells.filter((c) => c.attendance !== 'exempt').length,
        appeared: appeared.length,
        absent: cells.filter((c) => c.attendance === 'absent').length,
        pending: cells.filter((c) => c.attendance === null || (c.attendance === 'present' && c.marks === null)).length,
        average: values.length ? round2(values.reduce((s, v) => s + v, 0) / values.length) : null,
        averagePercent: values.length ? round2((values.reduce((s, v) => s + v, 0) / values.length / paper.totalMarks) * 100) : null,
        highest: values.length ? Math.max(...values) : null,
        lowest: values.length ? Math.min(...values) : null,
        passed,
        passPercent: appeared.length ? round2((passed / appeared.length) * 100) : null,
        grades,
      };
    };
    classes.push({
      classInfo: data.classInfo,
      summary: own ? null : summarise(data.rows), // a teacher sees their own papers only
      papers: data.papers.map((p) => ({
        ...p,
        ...statsFor(own ? data.rows.filter((r) => own(cg, r.sectionId, p.subjectId)) : data.rows, p),
        sections: data.sections.filter((s) => !own || own(cg, s.id, p.subjectId)).map((s) => ({
          sectionId: s.id,
          sectionName: s.name,
          teachers: (teachers.get(`${data.classInfo.id}-${s.id}-${p.subjectId}`) ?? []).map((t) => t.name),
          // with ids for the teacher-wise view (two teachers of one name stay apart)
          teacherList: (teachers.get(`${data.classInfo.id}-${s.id}-${p.subjectId}`) ?? []).map((t) => ({ id: t.id, name: t.name })),
          ...statsFor(data.rows.filter((r) => r.sectionId === s.id), p),
        })),
      })),
    });
  }
  classes.sort((a, b) => (a.classInfo.level ?? 0) - (b.classInfo.level ?? 0));
  return { exam: examDto(exam), gradeScale: scale, classes, mineOnly: Boolean(own) };
};

// Exam attendance of ONE day (default today), only the papers written that day. It comes from
// the DAILY REGISTER the form master takes (Absent / Leave = did not sit the papers), unless the
// award list of a paper says otherwise (what was entered there wins). With a parent phone, and
// per class + section whether that day's register is taken.
const absentees = async (campusId, examId, { date } = {}) => {
  const exam = await findExam(campusId, examId);
  const onDay = date ? String(date).slice(0, 10) : localToday();
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id, paper_date: onDay },
    include: [
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
    ],
  });
  if (!papers.length) return { exam: examDto(exam), date: onDay, rows: [], registers: [] };
  const classIds = [...new Set(papers.map((p) => p.class_group_id))];
  const enrollments = keepIn(await Enrollment.findAll({
    where: { campus_id: campusId, session_id: exam.session_id, class_group_id: classIds, status: STUDIED_SESSION },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
  }), await exclusionsOf(exam.id));
  const [marks, registers, candidates] = await Promise.all([
    ExamMark.findAll({ where: { exam_paper_id: papers.map((p) => p.id), enrollment_id: enrollments.map((e) => e.id) } }),
    registersOn({ exam, campusId, sessionId: exam.session_id, sectionIds: enrollments.map((e) => e.section_id), date: onDay }),
    ExamCandidate.findAll({ where: { exam_id: exam.id, enrollment_id: enrollments.map((e) => e.id) } }),
  ]);
  const markOf = new Map(marks.map((m) => [`${m.exam_paper_id}-${m.enrollment_id}`, m]));
  const rollOf = new Map(candidates.map((c) => [c.enrollment_id, c.roll_no]));
  const entered = (m) => m && !(m.attendance === 'present' && m.marks === null && m.obj_obtained === null && m.subj_obtained === null && !m.remarks);

  const found = [];
  for (const p of papers) {
    for (const e of enrollments.filter((x) => x.class_group_id === p.class_group_id)) {
      const m = markOf.get(`${p.id}-${e.id}`);
      let source = null; let remarks = null;
      // the daily register decides (as on the award list); the award list only for a student
      // not in the register; Exempt is never absent
      const reg = examAttendanceOf(registers.get(e.section_id)?.byStudent.get(e.student_id));
      if (m?.attendance === 'exempt') source = null;
      else if (reg) { if (reg.attendance === 'absent') { source = 'register'; remarks = reg.note; } }
      else if (entered(m) && m.attendance === 'absent') { source = 'award_list'; remarks = m.remarks; }
      if (source) found.push({ p, e, source, remarks });
    }
  }

  const studentIds = [...new Set(found.map((f) => f.e.student_id))];
  const contacts = studentIds.length
    ? await StudentContact.findAll({ where: { student_id: studentIds }, order: [['is_primary', 'DESC'], ['id', 'ASC']] })
    : [];
  const phoneOf = new Map();
  for (const c of contacts) {
    if (c.phone && !phoneOf.has(c.student_id)) phoneOf.set(c.student_id, { label: c.label, name: c.name, phone: c.phone });
  }
  const rows = found.map(({ p, e, source, remarks }) => ({
    paperId: p.id,
    date: day(p.paper_date),
    subject: p.subject?.name,
    classGroupId: p.class_group_id,
    className: p.classGroup?.name,
    level: p.classGroup?.level,
    sectionName: e.section?.name,
    enrollmentId: e.id,
    rollNo: rollOf.get(e.id) ?? null,
    student: { fullName: e.student?.full_name, fatherName: e.student?.father_name, grNo: e.student?.gr_no },
    contact: phoneOf.get(e.student_id) ?? null,
    source, // register = the daily register, award_list = entered on the award list
    remarks,
  })).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.level ?? 0) - (b.level ?? 0)
    || (a.sectionName ?? '').localeCompare(b.sectionName ?? '') || (a.student.fullName ?? '').localeCompare(b.student.fullName ?? ''));

  // each class + section writing a paper that day, and its register
  const sections = new Map();
  for (const e of enrollments) {
    const key = `${e.class_group_id}-${e.section_id}`;
    if (!sections.has(key)) {
      const cg = papers.find((p) => p.class_group_id === e.class_group_id)?.classGroup;
      sections.set(key, { classGroupId: e.class_group_id, className: cg?.name, level: cg?.level, sectionId: e.section_id, sectionName: e.section?.name, students: 0, status: registers.get(e.section_id)?.status ?? null });
    }
    sections.get(key).students += 1;
  }
  const registerList = [...sections.values()].sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || String(a.sectionName).localeCompare(String(b.sectionName)));
  return { exam: examDto(exam), date: onDay, rows, registers: registerList };
};

// The result gazette: every class of the exam (lowest class first) with its summary, toppers and
// each student's total, %, grade, positions and result (in merit order).
// classGroupId = one class only (the gazette's class filter, step 38).
const gazette = async (campusId, examId, { classGroupId } = {}) => {
  const exam = await findExam(campusId, examId);
  const classIds = (await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true }))
    .map((r) => r.class_group_id).filter((cg) => !classGroupId || cg === classGroupId);
  const classes = [];
  for (const cg of classIds) {
    const data = await classResults(exam, cg);
    const rank = (r) => (r.result === 'pass' ? 0 : r.result === 'fail' ? 1 : 2);
    classes.push({
      classInfo: data.classInfo,
      papers: data.papers.map((p) => ({ id: p.id, subject: p.subject, totalMarks: p.totalMarks })),
      summary: summarise(data.rows),
      rows: [...data.rows].sort((a, b) => rank(a) - rank(b) || (a.classPosition ?? 1e9) - (b.classPosition ?? 1e9) || b.percent - a.percent)
        .map((r) => ({
          enrollmentId: r.enrollmentId, rollNo: r.rollNo, classNo: r.classNo, sectionName: r.sectionName, student: r.student,
          obtained: r.obtained, max: r.max, percent: r.percent, grade: r.grade, result: r.result,
          sectionPosition: r.sectionPosition, classPosition: r.classPosition, failedSubjects: r.failedSubjects,
          subjects: r.subjects.map((x) => ({ paperId: x.paperId, attendance: x.attendance, marks: x.marks, passed: x.passed })),
        })),
    });
  }
  classes.sort((a, b) => (a.classInfo.level ?? 0) - (b.classInfo.level ?? 0));
  const all = classes.flatMap((c) => c.rows);
  const done = all.filter((r) => r.result !== 'pending');
  return {
    exam: examDto(exam),
    totals: {
      classes: classes.length,
      students: all.length,
      passed: done.filter((r) => r.result === 'pass').length,
      failed: done.filter((r) => r.result === 'fail').length,
      pending: all.length - done.length,
      passPercent: done.length ? round2((done.filter((r) => r.result === 'pass').length / done.length) * 100) : null,
    },
    classes,
  };
};

module.exports = {
  sessionCards, classResults, getResults, saveRemarks, analysis, absentees, summarise, gazette, overallRemarks, remarkOf, remarkForPercent, passPolicyOf,
};
