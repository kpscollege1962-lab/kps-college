const {
  sequelize, Exam, AcademicSession, ExamPaper, ExamAwardList, ExamMark, ExamCandidate, ClassGroup, Section, Subject, Enrollment, Student,
  StudentContact,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const {
  num, round2, scaleOf, gradeFor, passMarksOf, partsOf, subjectTeachers, findExam,
} = require('../utils/examRules');
const { examDto, policyOf } = require('./exams.service');
const { isMyFormMasterClass } = require('../../teacher/utils/formMaster');

const { localToday } = require('../../rota/utils/localDate');

const day = (d) => (d ? String(d).slice(0, 10) : null);

// Competition ranking (1, 1, 3) of the PASSED students by percentage, then marks obtained.
const rank = (rows, field) => {
  const passed = rows.filter((r) => r.result === 'pass').sort((a, b) => b.percent - a.percent || b.obtained - a.obtained);
  let prev = null;
  passed.forEach((r, i) => {
    const same = prev && prev.percent === r.percent && prev.obtained === r.obtained;
    r[field] = same ? prev[field] : i + 1;
    prev = r;
  });
};

// The result of every student of a class (all sections) in an exam.
//   result: pass | fail | pending (some marks not entered)
//   Absent = 0 marks and fails the paper; Exempt = left out of the student's total.
//   Pass = every counted paper passed. Positions: passed students only, in section and class.
const classResults = async (exam, classGroupId) => {
  const scale = scaleOf(exam);
  const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: exam.campus_id, session_id: exam.session_id }, attributes: ['id', 'name', 'level'] });
  if (!cls) throw new ApiError(404, 'Class not found in this exam\'s session');
  const papers = await ExamPaper.findAll({
    where: { exam_id: exam.id, class_group_id: classGroupId },
    include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }],
    order: [['paper_date', 'ASC'], ['start_time', 'ASC'], ['id', 'ASC']],
  });
  const enrollments = await Enrollment.findAll({
    where: { campus_id: exam.campus_id, session_id: exam.session_id, class_group_id: classGroupId, status: 'active' },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'date_of_birth', 'photo_url', 'address'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
    order: [[{ model: Section, as: 'section' }, 'name', 'ASC'], ['class_no', 'ASC']],
  });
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
    objTotal: partsOf(p).obj, subjTotal: partsOf(p).subj,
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
      const out = {
        paperId: p.id, subjectId: p.subjectId, subject: p.subject, totalMarks: p.totalMarks, passMarks: p.passMarks, attendance, marks: value, grade: null, passed: null,
        answerSheetUrl: m?.answer_sheet_url ?? null,
        // marks sheet: Objective / Oral and Subjective parts (total and obtained) and the subject %
        objTotal: p.objTotal, subjTotal: p.subjTotal,
        // a one-part paper (or marks entered before step 32): the whole mark is that part
        objMarks: m && attendance === 'present' ? (num(m.obj_obtained) ?? (p.subjTotal === 0 ? value : null)) : null,
        subjMarks: m && attendance === 'present' ? (num(m.subj_obtained) ?? (p.objTotal === 0 ? value : null)) : null,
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
    const result = pending ? 'pending' : failed > 0 ? 'fail' : 'pass';
    const counted = subjects.filter((x) => x.attendance !== 'exempt');
    const add = (f) => round2(counted.reduce((a, x) => a + (x[f] ?? 0), 0));
    const grade = pending ? null : result === 'fail' && failed > 0 ? scale[scale.length - 1] : gradeFor(percent, scale);
    return {
      enrollmentId: e.id,
      classNo: e.class_no,
      sectionId: e.section_id,
      sectionName: e.section?.name,
      rollNo: candOf.get(e.id)?.roll_no ?? null,
      remarks: candOf.get(e.id)?.remarks ?? null,
      student: {
        id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name,
        grNo: e.student?.gr_no, dateOfBirth: day(e.student?.date_of_birth), photoUrl: e.student?.photo_url ?? null, address: e.student?.address ?? null,
      },
      subjects,
      obtained: round2(obtained),
      max,
      percent,
      objMax: add('objTotal'), subjMax: add('subjTotal'), objObtained: add('objMarks'), subjObtained: add('subjMarks'),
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
        total, obtained, percent, grade, result, attendance, classStrength: data.rows.length,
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
    declaredOn: exam.results_published_at ? day(new Date(exam.results_published_at).toISOString()) : null,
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
  const rows = sectionId ? data.rows.filter((r) => r.sectionId === sectionId) : data.rows;
  const sheet = await sessionCards(exam, classGroupId, data);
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
    canEditRemarks: exam.status !== 'published' && (actor.manageResults || (Boolean(sectionId) && !actor.readResults)),
  };
};

// Form master (or office) remarks for the DMCs: [{ enrollmentId, remarks }].
const saveRemarks = async (campusId, examId, { classGroupId, sectionId, entries }, actor) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: remarks are locked');
  if (!actor.manageResults && !(await isMyFormMasterClass(actor.userId, campusId, classGroupId, sectionId))) {
    throw new ApiError(403, 'Only the form master of this class (or the exam office) can write remarks');
  }
  const enrollments = await Enrollment.findAll({
    where: { campus_id: campusId, session_id: exam.session_id, class_group_id: classGroupId, section_id: sectionId, status: 'active' },
    attributes: ['id'],
  });
  const valid = new Set(enrollments.map((e) => e.id));
  for (const e of entries) {
    if (!valid.has(e.enrollmentId)) throw new ApiError(422, 'A student is not in this section');
    const [row] = await ExamCandidate.findOrCreate({ where: { exam_id: exam.id, enrollment_id: e.enrollmentId } });
    await row.update({ remarks: e.remarks?.trim() || null, remarks_by: actor.userId });
  }
  return { saved: entries.length };
};

// Subject-wise evaluation: per paper (and per section) the appeared / absent counts, average,
// highest, lowest, pass %, grade spread and the teachers. Office only.
const analysis = async (campusId, examId, { classGroupId }) => {
  const exam = await findExam(campusId, examId);
  const scale = scaleOf(exam);
  const teachers = await subjectTeachers(campusId, exam.session_id);
  const classIds = classGroupId
    ? [classGroupId]
    : (await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true })).map((r) => r.class_group_id);
  const classes = [];
  for (const cg of classIds) {
    const data = await classResults(exam, cg);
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
      summary: summarise(data.rows),
      papers: data.papers.map((p) => ({
        ...p,
        ...statsFor(data.rows, p),
        sections: data.sections.map((s) => ({
          sectionId: s.id,
          sectionName: s.name,
          teachers: (teachers.get(`${data.classInfo.id}-${s.id}-${p.subjectId}`) ?? []).map((t) => t.name),
          ...statsFor(data.rows.filter((r) => r.sectionId === s.id), p),
        })),
      })),
    });
  }
  classes.sort((a, b) => (a.classInfo.level ?? 0) - (b.classInfo.level ?? 0));
  return { exam: examDto(exam), gradeScale: scale, classes };
};

// Exam attendance: every student marked Absent in a paper, with a parent phone.
// Exam attendance of ONE day (default today): only the papers written that day.
const absentees = async (campusId, examId, { date } = {}) => {
  const exam = await findExam(campusId, examId);
  const onDay = date ? String(date).slice(0, 10) : localToday();
  const marks = await ExamMark.findAll({
    where: { attendance: 'absent' },
    include: [
      {
        model: ExamPaper, as: 'paper', required: true, where: { exam_id: exam.id, paper_date: onDay },
        include: [
          { model: Subject, as: 'subject', attributes: ['id', 'name'] },
          { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
        ],
      },
      {
        model: Enrollment, as: 'enrollment',
        include: [
          { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
          { model: Section, as: 'section', attributes: ['id', 'name'] },
        ],
      },
    ],
  });
  const studentIds = [...new Set(marks.map((m) => m.enrollment?.student?.id).filter(Boolean))];
  const contacts = studentIds.length
    ? await StudentContact.findAll({ where: { student_id: studentIds }, order: [['is_primary', 'DESC'], ['id', 'ASC']] })
    : [];
  const phoneOf = new Map();
  for (const c of contacts) {
    if (c.phone && !phoneOf.has(c.student_id)) phoneOf.set(c.student_id, { label: c.label, name: c.name, phone: c.phone });
  }
  const candidates = await ExamCandidate.findAll({ where: { exam_id: exam.id, enrollment_id: marks.map((m) => m.enrollment_id) } });
  const rollOf = new Map(candidates.map((c) => [c.enrollment_id, c.roll_no]));
  const rows = marks.map((m) => ({
    paperId: m.exam_paper_id,
    date: day(m.paper?.paper_date),
    subject: m.paper?.subject?.name,
    classGroupId: m.paper?.class_group_id,
    className: m.paper?.classGroup?.name,
    level: m.paper?.classGroup?.level,
    sectionName: m.enrollment?.section?.name,
    enrollmentId: m.enrollment_id,
    rollNo: rollOf.get(m.enrollment_id) ?? null,
    student: { fullName: m.enrollment?.student?.full_name, fatherName: m.enrollment?.student?.father_name, grNo: m.enrollment?.student?.gr_no },
    contact: phoneOf.get(m.enrollment?.student?.id) ?? null,
    remarks: m.remarks,
  })).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.level ?? 0) - (b.level ?? 0)
    || (a.sectionName ?? '').localeCompare(b.sectionName ?? '') || (a.student.fullName ?? '').localeCompare(b.student.fullName ?? ''));
  return { exam: examDto(exam), date: onDay, rows };
};

// The result gazette: every class of the exam (lowest class first) with its summary, toppers and
// each student's total, %, grade, positions and result (in merit order).
const gazette = async (campusId, examId) => {
  const exam = await findExam(campusId, examId);
  const classIds = (await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true }))
    .map((r) => r.class_group_id);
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
          enrollmentId: r.enrollmentId, rollNo: r.rollNo, sectionName: r.sectionName, student: r.student,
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

module.exports = { sessionCards, classResults, getResults, saveRemarks, analysis, absentees, summarise, gazette };
