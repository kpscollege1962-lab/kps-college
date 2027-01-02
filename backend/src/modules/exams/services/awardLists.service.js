const { Op } = require('sequelize');
const {
  sequelize, Exam, ExamPaper, ExamAwardList, ExamMark, ExamCandidate,
  ClassGroup, Section, Subject, Enrollment, Student, User,
} = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const { sessionIdsFor } = require('../../../utils/currentSession');
const ApiError = require('../../../utils/ApiError');
const { uploadBufferToCloudinary, deleteFromCloudinary } = require('../../../utils/cloudinaryUpload');
const { num, round2, passMarksOf, partsOf, paperTotalOf, subjectTeachers, teaches, findExam, paperEndsAt, marksClosedReason, sheetPagesOf, sheetPagesText } = require('../utils/examRules');
const { pageCountOf } = require('../../../utils/pageCount');
const { examDto } = require('./exams.service');
const { exclusionsOf, keepIn } = require('../utils/exclusions');
const { registersOn, examAttendanceOf, REGISTER_LABEL } = require('../utils/registerAttendance');
const { copiesOf, claimCopy, paperPagesFor } = require('./paperCopies.service');
const { autoAttendanceFor, presenceOf, refitPaperMarks, weightageValues } = require('../utils/paperWeightage');

const { normalSerial } = require('../utils/serialNo');

const day = (d) => (d ? String(d).slice(0, 10) : null);

// Can this actor enter marks in this paper + section now? -> null (yes) or the reason (no).
const lockReason = (exam, list, actor) => {
  if (exam.status === 'published') return 'Results are published: the exam office must unpublish them first';
  if (list?.status === 'submitted') return 'This award list is submitted. Ask the exam office to unlock it to make a change.';
  if (actor.manageMarks) return null;
  // marks entry opens BY ITSELF on each paper's date once the paper is over (marksClosedReason):
  // a teacher only waits while the date sheet is still a draft (step 38)
  if (exam.status === 'draft') return 'The date sheet of this exam is not published yet';
  return null;
};

const paperOf = async (exam, paperId) => {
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

const sectionOf = async (paper, sectionId) => {
  const section = await Section.findOne({ where: { id: sectionId, class_group_id: paper.class_group_id } });
  if (!section) throw new ApiError(404, 'Section not found in this class');
  return section;
};

// Office (read/manage ExamMarks) sees every list; a teacher only papers they teach (timetable).
const assertMayOpen = async (exam, paper, sectionId, actor, { write = false } = {}) => {
  if (write ? actor.manageMarks : actor.readMarks) return;
  const map = await subjectTeachers(exam.campus_id, exam.session_id);
  if (!teaches(map, actor.staffId, paper.class_group_id, paper.subject_id, sectionId)) {
    throw new ApiError(403, 'Only the teacher of this subject in this class (or the exam office) can enter its marks');
  }
};

// register = that section's daily register of the paper's day (registersOn) or null.
// Attendance is the REGISTER'S (user's rule, Dec 2026: not typed twice, not changeable here):
// on a list that can still be changed (`live`) a student in the register is Present (Present /
// Late) or Absent (Absent / Leave), whatever was saved; only Exempt (the paper excused) stays.
// A student missing from the register (register not taken) is marked on the list. `notes` (the
// paper is over): an absent student's remarks say why ("Absent in the daily register: …").
// `copies` = the printed copies of a paper answered on the question paper (step 74), else null.
const rowsFor = async (exam, paper, sectionId, { register = null, live = false, notes = false, copies = null } = {}) => {
  const enrollments = keepIn(await Enrollment.findAll({
    where: { campus_id: exam.campus_id, session_id: exam.session_id, class_group_id: paper.class_group_id, section_id: sectionId, status: STUDIED_SESSION },
    include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'photo_url'] }],
    order: [['class_no', 'ASC']],
  }), await exclusionsOf(exam.id)); // left out of the exam (step 38): not on the award list
  const [marks, candidates] = await Promise.all([
    ExamMark.findAll({ where: { exam_paper_id: paper.id, enrollment_id: enrollments.map((e) => e.id) } }),
    ExamCandidate.findAll({ where: { exam_id: exam.id, enrollment_id: enrollments.map((e) => e.id) } }),
  ]);
  const markOf = new Map(marks.map((m) => [m.enrollment_id, m]));
  // weightage (step 65): the attendance marks worked out from the register, and the days behind them
  const parts = partsOf(paper);
  const autoAtt = await autoAttendanceFor(exam, paper, enrollments);
  const presence = parts.att > 0 ? await presenceOf(exam, enrollments.map((e) => e.student_id)) : new Map();
  const rollOf = new Map(candidates.map((c) => [c.enrollment_id, c.roll_no]));
  // the award list goes by roll number (1001, 1002 …; numbers compared as numbers), students
  // without one last in class-number order; the page and the print number the rows 1, 2, 3 …
  const byRoll = (a, b) => {
    const ra = rollOf.get(a.id);
    const rb = rollOf.get(b.id);
    if (ra && rb) return String(ra).localeCompare(String(rb), undefined, { numeric: true });
    if (ra || rb) return ra ? -1 : 1;
    return (a.class_no ?? 0) - (b.class_no ?? 0);
  };
  return [...enrollments].sort(byRoll).map((e, i) => {
    const m = markOf.get(e.id);
    const reg = register?.byStudent.get(e.student_id) ?? null;
    const fromReg = examAttendanceOf(reg);
    // nothing entered yet (a row holding only an answer sheet number counts as nothing)
    const empty = !m || (m.attendance === 'present' && m.marks === null && m.obj_obtained === null && m.subj_obtained === null
      && m.attendance_obtained === null && m.performance_obtained === null && !m.remarks);
    const stored = empty ? null : m.attendance;
    const auto = Boolean(live && fromReg && stored !== 'exempt');
    return {
      enrollmentId: e.id,
      serialNo: i + 1,
      classNo: e.class_no,
      rollNo: rollOf.get(e.id) ?? null,
      student: { id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name, grNo: e.student?.gr_no, photoUrl: e.student?.photo_url ?? null },
      // null = nothing entered yet; 'register' = locked to the daily register
      // an exam without the register (step 43): everyone present unless marked otherwise
      attendance: auto ? fromReg.attendance : (stored ?? (exam.attendance_from_register === false ? 'present' : null)),
      attendanceFrom: auto ? 'register' : (stored ? 'award_list' : (exam.attendance_from_register === false ? 'everyone_present' : null)),
      register: reg ? { status: reg.status, label: REGISTER_LABEL[reg.status], remarks: reg.remarks ?? null } : null,
      marks: m ? num(m.marks) : null,
      objMarks: m ? num(m.obj_obtained) : null,
      subjMarks: m ? num(m.subj_obtained) : null,
      // the paper part alone (one box) and the weightage parts (step 65); attendanceAuto = from the
      // register (present + late out of the days marked × the attendance marks), used when none is typed
      paperMarks: m ? (parts.split ? (m.obj_obtained !== null && m.subj_obtained !== null ? round2(num(m.obj_obtained) + num(m.subj_obtained)) : null)
        : num(parts.only === 'obj' ? m.obj_obtained : m.subj_obtained) ?? (parts.weighted ? null : num(m.marks))) : null,
      attendanceMarks: m ? num(m.attendance_obtained) : null,
      performanceMarks: m ? num(m.performance_obtained) : null,
      attendanceAuto: autoAtt.get(e.id) ?? null,
      registerDays: parts.att > 0 ? (presence.get(e.student_id) ?? { present: 0, days: 0 }) : null,
      remarks: auto && notes && fromReg.note && !m?.remarks ? fromReg.note : (m?.remarks ?? null),
      answerSheetNo: m?.answer_sheet_no ?? null,
      answerSheet: m?.answer_sheet_url ? { url: m.answer_sheet_url, name: m.answer_sheet_name } : null,
      // extra (continuation) sheets given with the answer sheet, and their checked copies (step 38)
      extraSheets: m?.extra_sheets ?? null,
      extraSheetNos: m?.extra_sheet_nos ?? [],
      singleSheetNos: (m?.extra_sheet_singles ?? []).filter((n) => (m?.extra_sheet_nos ?? []).includes(n)),
      // pages the checked answer copy must have (answer sheet 4 + continuation sheets, step 57)
      // or the pages of the student's own question paper (step 74)
      sheetPages: sheetPagesOf(m?.extra_sheet_nos ?? [], m?.extra_sheet_singles ?? [], copies ? { pages: paperPagesFor(copies, m?.answer_sheet_no) } : null),
      extraSheetFiles: (m?.extra_sheet_files ?? []).map((f) => ({ url: f.url, name: f.name })),
    };
  });
};

const getAwardList = async (campusId, examId, paperId, sectionId, actor) => {
  const exam = await findExam(campusId, examId);
  const paper = await paperOf(exam, paperId);
  const section = await sectionOf(paper, sectionId);
  await assertMayOpen(exam, paper, sectionId, actor);
  const list = await ExamAwardList.findOne({
    where: { exam_paper_id: paper.id, section_id: sectionId },
    include: [{ model: User, as: 'submittedByUser', attributes: ['id', 'first_name', 'last_name', 'gender'] }],
  });
  const teachers = (await subjectTeachers(campusId, exam.session_id)).get(`${paper.class_group_id}-${sectionId}-${paper.subject_id}`) ?? [];
  const reason = lockReason(exam, list, actor);
  // the section's daily register of the paper's day: the exam attendance comes from it
  const register = (await registersOn({ exam, campusId, sessionId: exam.session_id, sectionIds: [Number(sectionId)], date: day(paper.paper_date) })).get(Number(sectionId)) ?? null;
  const marksOpenNow = !marksClosedReason(paper);
  const copies = paper.answer_on_paper ? (await copiesOf([paper.id])).get(paper.id) : null;
  let editable = !reason;
  if (editable && !actor.manageMarks) {
    // a reader without write rights (principal) or a teacher of another subject cannot write
    const map = await subjectTeachers(campusId, exam.session_id);
    editable = teaches(map, actor.staffId, paper.class_group_id, paper.subject_id, sectionId);
  }
  return {
    exam: examDto(exam),
    paper: {
      id: paper.id, subjectId: paper.subject_id, subject: paper.subject?.name, classGroupId: paper.class_group_id,
      className: paper.classGroup?.name, date: day(paper.paper_date), totalMarks: num(paper.total_marks), passMarks: passMarksOf(paper, exam),
      // Objective / Oral and Subjective parts: `split` = two mark boxes per student
      objMarks: partsOf(paper).obj, subjMarks: partsOf(paper).subj, split: partsOf(paper).split,
      // weightage (step 65): marks for attendance / class performance; paperMarks = the paper part
      attendanceMarks: partsOf(paper).att, performanceMarks: partsOf(paper).perf, paperMarks: partsOf(paper).core, weighted: partsOf(paper).weighted,
      // oral = no answer sheets (step 42); the sheet numbers come from the hall supervisor
      mode: paper.paper_mode === 'oral' ? 'oral' : 'written',
      // answered on the question paper: the serial number printed on it is the sheet number (step 74)
      answerOnPaper: Boolean(paper.answer_on_paper),
    },
    // the serial numbers printed for this paper and who has them (any section of the class)
    copies: copies ? copies.map((c) => ({ serialNo: c.serialNo, pages: c.pages, setLabel: c.setLabel, enrollmentId: c.enrollmentId, student: c.student })) : null,
    section: { id: section.id, name: section.name },
    teachers: teachers.map((t) => t.name),
    status: list?.status ?? 'none',
    submittedAt: list?.submitted_at ?? null,
    submittedBy: list?.submittedByUser ? [list.submittedByUser.first_name, list.submittedByUser.last_name].filter(Boolean).join(' ') : null,
    unlockReason: list?.unlock_reason ?? null,
    editable,
    lockReason: editable ? null : (reason ?? 'View only'),
    // the paper is not over yet: no marks / attendance / remarks / checked sheets (answer sheet
    // numbers may be typed, they go on the covers printed before the paper)
    marksOpen: marksOpenNow,
    // { date, status: submitted | draft | null (not taken) }
    register: { date: day(paper.paper_date), status: register?.status ?? null },
    // false = this exam's checked answer copies are not page-counted (step 71)
    pagesChecked: exam.check_sheet_pages !== false,
    marksClosedReason: marksClosedReason(paper),
    paperEndsAt: paperEndsAt(paper)?.toISOString() ?? null,
    canUnlock: actor.manageMarks && list?.status === 'submitted' && exam.status !== 'published',
    // the office or the paper's teacher may change the attendance / class performance marks
    // until an award list of the paper is submitted (step 65)
    weightage: await weightageState(exam, paper, actor),
    // the register's attendance only on a list that can still be changed (a submitted list
    // shows what was saved)
    students: await rowsFor(exam, paper, sectionId, { register, live: !reason, notes: marksOpenNow, copies }),
  };
};

// Save the marks (draft) and, with `submit`, lock the list. Each record: { enrollmentId,
// attendance: present|absent|exempt, marks, remarks }. Absent / exempt store no marks.
const saveAwardList = async (campusId, examId, paperId, sectionId, actor, { records, submit = false }) => {
  const exam = await findExam(campusId, examId);
  const paper = await paperOf(exam, paperId);
  await sectionOf(paper, sectionId);
  await assertMayOpen(exam, paper, sectionId, actor, { write: true });
  const enrollments = keepIn(await Enrollment.findAll({
    where: { campus_id: campusId, session_id: exam.session_id, class_group_id: paper.class_group_id, section_id: sectionId, status: STUDIED_SESSION },
    attributes: ['id', 'class_group_id', 'section_id', 'student_id'],
  }), await exclusionsOf(exam.id));
  const valid = new Set(enrollments.map((e) => e.id));
  const studentOf = new Map(enrollments.map((e) => [e.id, e.student_id]));
  const parts = partsOf(paper);
  // the daily register of the paper's day decides Present / Absent (Exempt stays)
  const register = (await registersOn({ exam, campusId, sessionId: exam.session_id, sectionIds: [Number(sectionId)], date: day(paper.paper_date) })).get(Number(sectionId)) ?? null;
  const given = (v) => v !== null && v !== undefined && v !== '';
  const check = (v, max, label) => {
    const m = Number(v);
    if (!Number.isFinite(m) || m < 0 || m > max) throw new ApiError(422, `${label} must be between 0 and ${max}`);
    if (Math.round(m * 100) !== Math.round(m * 100 * 1e6) / 1e6) throw new ApiError(422, 'Marks can have at most 2 decimals');
    return m;
  };
  // weightage (step 65): attendance marks left blank come from the register
  const auto = parts.att > 0 ? await autoAttendanceFor(exam, paper, enrollments) : new Map();
  // the marks of one record: { marks (whole paper, null = not complete), obj, subj, att, perf }.
  // Without weightage the one box is `marks` (= the whole paper); with it the paper part is
  // `paperMarks` (one box) or objMarks + subjMarks, plus attendanceMarks / performanceMarks.
  const marksOf = (r, { fill = true } = {}) => {
    if ((r.attendance ?? 'present') !== 'present') return { marks: null, obj: null, subj: null, att: null, perf: null };
    let obj = null;
    let subj = null;
    if (parts.split) {
      obj = given(r.objMarks) ? check(r.objMarks, parts.obj, 'Objective / Oral marks') : null;
      subj = given(r.subjMarks) ? check(r.subjMarks, parts.subj, 'Subjective marks') : null;
    } else {
      const box = parts.weighted ? r.paperMarks : (given(r.paperMarks) ? r.paperMarks : r.marks);
      const m = given(box) ? check(box, parts.core, parts.weighted ? 'Paper marks' : 'Marks') : null;
      if (parts.only === 'obj') obj = m; else subj = m;
    }
    const perf = parts.perf > 0 && given(r.performanceMarks) ? check(r.performanceMarks, parts.perf, 'Class performance marks') : null;
    let att = parts.att > 0 && given(r.attendanceMarks) ? check(r.attendanceMarks, parts.att, 'Attendance marks') : null;
    const nothingElse = obj === null && subj === null && perf === null;
    // the register's own figure sent back for a student with nothing else entered = nothing typed
    if (att !== null && nothingElse && att === (auto.get(r.enrollmentId) ?? null)) att = null;
    // the register's attendance marks go in once something else is entered for the student
    if (fill && att === null && parts.att > 0 && (obj !== null || subj !== null || perf !== null)) att = auto.get(r.enrollmentId) ?? null;
    return { marks: paperTotalOf(parts, { obj, subj, att, perf }), obj, subj, att, perf };
  };
  // answer sheet / extra sheet numbers are written by the hall supervisor (step 42, exam
  // duties): the award list keeps what is stored and never changes them, except that an absent /
  // exempt student has no answer sheet (cleared)
  for (const r of records) {
    if (!valid.has(r.enrollmentId)) throw new ApiError(422, 'A student in the list is not in this section');
    const fromReg = examAttendanceOf(register?.byStudent.get(studentOf.get(r.enrollmentId)) ?? null);
    r.fromRegister = Boolean(fromReg && r.attendance !== 'exempt');
    if (r.fromRegister) r.attendance = fromReg.attendance;
    r.off = r.attendance === 'absent' || r.attendance === 'exempt';
  }
  // before the paper is over nothing on the award list may change (the hall supervisor writes
  // the sheet numbers on the Exam hall page)
  const closed = marksClosedReason(paper);
  for (const r of records) r.parsed = marksOf(r, { fill: !closed });
  if (closed && submit) throw new ApiError(409, closed);

  await sequelize.transaction(async (transaction) => {
    let list = await ExamAwardList.findOne({ where: { exam_paper_id: paper.id, section_id: sectionId }, transaction, lock: transaction.LOCK.UPDATE });
    const reason = lockReason(exam, list, actor);
    if (reason) throw new ApiError(409, reason);
    if (!list) list = await ExamAwardList.create({ exam_paper_id: paper.id, section_id: sectionId, status: 'draft' }, { transaction });

    const existing = await ExamMark.findAll({ where: { exam_paper_id: paper.id, enrollment_id: [...valid] }, transaction });
    const byEnrollment = new Map(existing.map((m) => [m.enrollment_id, m]));
    if (closed) {
      for (const r of records) {
        const row = byEnrollment.get(r.enrollmentId);
        // nothing may differ from what is stored (a row holding only a sheet number is stored
        // as 'present' without marks)
        const storedAtt = row ? row.attendance : null;
        const sentAtt = r.attendance ?? null;
        // the register's attendance is not a change typed here
        const attSame = r.fromRegister || sentAtt === storedAtt || (sentAtt === null && storedAtt === 'present');
        const same = attSame
          && r.parsed.marks === (row ? num(row.marks) : null)
          && r.parsed.obj === (row ? num(row.obj_obtained) : null)
          && r.parsed.subj === (row ? num(row.subj_obtained) : null)
          && (r.parsed.att === (row ? num(row.attendance_obtained) : null) || (!row?.attendance_obtained && r.parsed.att === (auto.get(r.enrollmentId) ?? null)))
          && r.parsed.perf === (row ? num(row.performance_obtained) : null)
          && (r.remarks?.trim() || null) === (row?.remarks ?? null);
        if (!same) throw new ApiError(409, closed);
      }
      return;
    }
    for (const r of records) {
      const attendance = r.attendance ?? 'present';
      const hasMarks = r.parsed.marks !== null || r.parsed.obj !== null || r.parsed.subj !== null || r.parsed.att !== null || r.parsed.perf !== null;
      const values = {
        attendance,
        marks: r.parsed.marks,
        obj_obtained: r.parsed.obj,
        subj_obtained: r.parsed.subj,
        attendance_obtained: r.parsed.att,
        performance_obtained: r.parsed.perf,
        remarks: r.remarks?.trim() || null,
        entered_by: actor.userId,
      };
      const row = byEnrollment.get(r.enrollmentId);
      values.answer_sheet_no = r.off ? null : (row?.answer_sheet_no ?? null);
      values.extra_sheet_nos = r.off ? [] : (row?.extra_sheet_nos ?? []);
      values.extra_sheet_singles = r.off ? [] : (row?.extra_sheet_singles ?? []);
      values.extra_sheets = Math.max(values.extra_sheet_nos.length, row?.extra_sheet_files?.length ?? 0) || null;
      if (!r.attendance && !hasMarks && !values.remarks && !values.answer_sheet_no && !values.extra_sheet_nos.length && !row?.answer_sheet_url && !row?.extra_sheet_files?.length) {
        if (row) await row.destroy({ transaction }); // cleared
        byEnrollment.delete(r.enrollmentId);
        continue;
      }
      if (row) await row.update(values, { transaction });
      else byEnrollment.set(r.enrollmentId, await ExamMark.create({ ...values, exam_paper_id: paper.id, enrollment_id: r.enrollmentId }, { transaction }));
    }

    if (submit) {
      const missing = [...valid].filter((id) => {
        const m = byEnrollment.get(id);
        return !m || (m.attendance === 'present' && m.marks === null);
      });
      const what = [
        parts.split ? 'Objective / Oral and Subjective marks' : 'the paper marks',
        parts.att > 0 ? 'attendance marks' : null, parts.perf > 0 ? 'class performance marks' : null,
      ].filter(Boolean);
      if (missing.length) throw new ApiError(422, parts.split || parts.weighted
        ? `${missing.length} student(s) have marks missing: enter ${what.join(', ').replace(/, ([^,]*)$/, ' and $1')}, or mark them Absent / Exempt`
        : `${missing.length} student(s) have no marks: enter marks or mark them Absent / Exempt`);
      await list.update({ status: 'submitted', submitted_by: actor.userId, submitted_at: new Date() }, { transaction });
    }
  });
  return getAwardList(campusId, examId, paperId, sectionId, actor);
};

// ── Paper weightage (step 65) ────────────────────────────────────────────────
// The office (manage ExamMarks / update Exam on the date sheet) or a teacher of the paper may set
// how many of the paper's marks are for attendance and class performance, until the results are
// published or an award list of the paper is submitted.
const weightageState = async (exam, paper, actor) => {
  let reason = null;
  if (exam.status === 'published') reason = 'Results are published';
  else if (await ExamAwardList.count({ where: { exam_paper_id: paper.id, status: 'submitted' } })) {
    reason = 'An award list of this paper is submitted: the exam office must unlock it first';
  }
  let mine = actor.manageMarks;
  if (!mine) mine = teaches(await subjectTeachers(exam.campus_id, exam.session_id), actor.staffId, paper.class_group_id, paper.subject_id);
  if (!mine && !reason) reason = 'Only the exam office or the teacher of this paper can change it';
  return { canChange: !reason, reason };
};

const setPaperWeightage = async (campusId, examId, paperId, actor, body) => {
  const exam = await findExam(campusId, examId);
  const paper = await paperOf(exam, paperId);
  const state = await weightageState(exam, paper, actor);
  if (!state.canChange) throw new ApiError(exam.status === 'published' || state.reason.startsWith('An award') ? 409 : 403, state.reason);
  const values = weightageValues(body, paper.total_marks, paper.obj_marks);
  await sequelize.transaction(async (transaction) => {
    const row = await ExamPaper.findByPk(paper.id, { transaction, lock: transaction.LOCK.UPDATE });
    const before = partsOf(row);
    const after = partsOf({ ...row.get({ plain: true }), ...values });
    await refitPaperMarks(exam, row, before, after, transaction);
    await row.update(values, { transaction });
  });
  const fresh = await ExamPaper.findByPk(paper.id);
  const p = partsOf(fresh);
  return { paperId: fresh.id, attendanceMarks: p.att, performanceMarks: p.perf, paperMarks: p.core, totalMarks: p.total };
};

const unlockAwardList = async (campusId, examId, paperId, sectionId, actor, reason) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: unpublish them first');
  const paper = await paperOf(exam, paperId);
  const list = await ExamAwardList.findOne({ where: { exam_paper_id: paper.id, section_id: sectionId } });
  if (!list || list.status !== 'submitted') throw new ApiError(409, 'This award list is not submitted');
  await list.update({ status: 'draft', unlocked_by: actor.userId, unlocked_at: new Date(), unlock_reason: reason?.trim() || null });
  return getAwardList(campusId, examId, paperId, sectionId, actor);
};

// Every (paper, section) of the exam with its progress: the office's marks grid.
// For a teacher (no read ExamMarks) only the papers they teach.
const awardListProgress = async (campusId, examId, actor) => {
  const exam = await findExam(campusId, examId);
  const [papers, teachers] = await Promise.all([
    ExamPaper.findAll({
      where: { exam_id: exam.id },
      include: [
        { model: Subject, as: 'subject', attributes: ['id', 'name'] },
        { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'], include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }] },
      ],
      order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], ['paper_date', 'ASC'], ['id', 'ASC']],
    }),
    subjectTeachers(campusId, exam.session_id),
  ]);
  const paperIds = papers.map((p) => p.id);
  const [lists, counts, students] = await Promise.all([
    paperIds.length ? ExamAwardList.findAll({ where: { exam_paper_id: paperIds }, raw: true }) : [],
    paperIds.length ? sequelize.query(
      `SELECT m.exam_paper_id AS paperId, e.section_id AS sectionId, COUNT(*) AS n
         FROM exam_marks m JOIN enrollments e ON e.id = m.enrollment_id
        WHERE m.exam_paper_id IN (:ids) AND (m.attendance <> 'present' OR m.marks IS NOT NULL)
        GROUP BY m.exam_paper_id, e.section_id`,
      { replacements: { ids: paperIds }, type: sequelize.QueryTypes.SELECT },
    ) : [],
    Enrollment.findAll({
      where: { campus_id: campusId, session_id: exam.session_id, status: STUDIED_SESSION },
      attributes: ['id', 'class_group_id', 'section_id'],
      raw: true,
    }),
  ]);
  // students per section, without those left out of the exam (step 38)
  const ex = await exclusionsOf(exam.id);
  const studentsOf = new Map();
  for (const e of keepIn(students, ex)) {
    const k = `${e.class_group_id}-${e.section_id}`;
    studentsOf.set(k, (studentsOf.get(k) ?? 0) + 1);
  }
  const listOf = new Map(lists.map((l) => [`${l.exam_paper_id}-${l.section_id}`, l]));
  const enteredOf = new Map(counts.map((c) => [`${c.paperId}-${c.sectionId}`, Number(c.n)]));

  const rows = [];
  for (const p of papers) {
    for (const s of p.classGroup?.sections ?? []) {
      const teacherList = teachers.get(`${p.class_group_id}-${s.id}-${p.subject_id}`) ?? [];
      if (!actor.readMarks && !teacherList.some((t) => t.id === actor.staffId)) continue;
      const total = studentsOf.get(`${p.class_group_id}-${s.id}`) ?? 0;
      if (!total) continue;
      rows.push({
        paperId: p.id,
        classGroupId: p.class_group_id,
        className: p.classGroup?.name,
        level: p.classGroup?.level,
        sectionId: s.id,
        sectionName: s.name,
        subjectId: p.subject_id,
        subject: p.subject?.name,
        date: day(p.paper_date),
        marksOpen: !marksClosedReason(p),
        totalMarks: num(p.total_marks),
        teachers: teacherList.map((t) => t.name),
        status: listOf.get(`${p.id}-${s.id}`)?.status ?? 'none',
        entered: Math.min(total, enteredOf.get(`${p.id}-${s.id}`) ?? 0),
        students: total,
      });
    }
  }
  const submitted = rows.filter((r) => r.status === 'submitted').length;
  return { exam: examDto(exam), rows, totals: { lists: rows.length, submitted, pending: rows.length - submitted } };
};

// A teacher's exams at the campus (active session) with the award lists they must fill.
const myAwardLists = async (campusId, actor) => {
  // the exams of every active session (two may be active together after a partial promotion)
  const sessionIds = await sessionIdsFor(null);
  if (!sessionIds.length) return { exams: [] };
  const exams = await Exam.findAll({ where: { campus_id: campusId, session_id: sessionIds }, order: [['start_date', 'DESC'], ['id', 'DESC']] });
  const out = [];
  for (const exam of exams) {
    const { rows, totals } = await awardListProgress(campusId, exam.id, { ...actor, readMarks: false });
    if (rows.length) out.push({ exam: examDto(exam), rows, totals });
  }
  return { exams: out };
};

// ── Checked answer sheets ────────────────────────────────────────────────────
// The teacher of the subject (or the exam office) attaches a student's checked answer sheet
// (photo / PDF) to the award list; replaced or removed until the result is published. Students
// see theirs with the result.
const findMarkRow = async (campusId, examId, paperId, enrollmentId, actor) => {
  const exam = await findExam(campusId, examId);
  if (exam.status === 'published') throw new ApiError(409, 'Results are published: unpublish them first');
  const paper = await paperOf(exam, paperId);
  const enrollment = await Enrollment.findOne({
    where: { id: enrollmentId, campus_id: campusId, session_id: exam.session_id, class_group_id: paper.class_group_id },
  });
  if (!enrollment) throw new ApiError(404, 'Student not found in this class');
  if ((await exclusionsOf(exam.id)).isOut(enrollment)) throw new ApiError(409, 'This student is left out of the exam');
  await assertMayOpen(exam, paper, enrollment.section_id, actor, { write: true });
  if (paper.paper_mode === 'oral') throw new ApiError(409, 'This is an oral paper: it has no answer sheets');
  const closed = marksClosedReason(paper);
  if (closed) throw new ApiError(409, closed.replace('Marks can be entered', 'Checked answer sheets can be attached'));
  // absent (daily register or award list) / exempt: no answer sheet
  const reg = (await registersOn({ exam, campusId, sessionId: exam.session_id, sectionIds: [enrollment.section_id], date: day(paper.paper_date) }))
    .get(enrollment.section_id)?.byStudent.get(enrollment.student_id) ?? null;
  const existing = await ExamMark.findOne({ where: { exam_paper_id: paper.id, enrollment_id: enrollment.id }, attributes: ['attendance'] });
  if (existing?.attendance === 'exempt') throw new ApiError(409, 'This student is exempt from this paper: no answer sheet');
  if (examAttendanceOf(reg)?.attendance === 'absent' || (!reg && existing?.attendance === 'absent')) {
    throw new ApiError(409, 'This student was absent: no answer sheet');
  }
  const [row] = await ExamMark.findOrCreate({
    where: { exam_paper_id: paper.id, enrollment_id: enrollment.id },
    defaults: { attendance: 'present', marks: null, entered_by: actor.userId },
  });
  return row;
};

// The checked answer copy = ONE file with every page: the answer sheet (4 pages) and the
// continuation sheets entered in the hall (double 4, single 2 pages) (step 57). A file with a page
// missing (or more pages than entered) is refused, nothing is saved.
// A paper answered on the question paper (step 74) needs its serial number: `serialNo` (the scanned
// pile reads it from the page), or the one the student already has.
const uploadAnswerSheet = async (campusId, examId, paperId, enrollmentId, actor, file, serialNo = null) => {
  if (!file) throw new ApiError(422, 'Choose the answer sheet (photo or PDF)');
  const row = await findMarkRow(campusId, examId, paperId, enrollmentId, actor);
  const exam = await findExam(campusId, examId);
  const paper = await paperOf(exam, paperId);
  let copy = null;
  if (paper.answer_on_paper) {
    const wanted = serialNo || row.answer_sheet_no;
    if (!wanted) throw new ApiError(422, 'Choose the serial number of this student\'s question paper first');
    if (serialNo && row.answer_sheet_url && normalSerial(serialNo) !== row.answer_sheet_no) {
      throw new ApiError(409, `This student already has the paper ${row.answer_sheet_no} attached: remove it first`);
    }
    copy = await claimCopy(paper, row.enrollment_id, wanted);
  }
  const need = sheetPagesOf(row.extra_sheet_nos, row.extra_sheet_singles, copy ? { pages: copy.pages } : null);
  // step 71: an exam marked so (the Dec 2026 Annual Examination) takes the file without counting pages
  const got = exam.check_sheet_pages === false ? need.expected : await pageCountOf(file.buffer);
  if (got === null) throw new ApiError(422, 'Upload the answer sheet as a PDF or photos (scan every page): the pages of this file cannot be counted');
  if (got < need.expected) {
    const missing = need.expected - got;
    throw new ApiError(422, `${missing} page${missing === 1 ? ' is' : 's are'} missing: it needs ${need.expected} pages (${sheetPagesText(need)}), the file has ${got}. Scan every page and upload again.`);
  }
  if (got > need.expected) {
    throw new ApiError(422, `The file has ${got} pages but the entry says ${need.expected} (${sheetPagesText(need)}). Check the continuation sheets on the Exam hall page (Double = 4 pages, Single = 2) or remove the extra pages.`);
  }
  let up;
  try {
    up = await uploadBufferToCloudinary(file.buffer, 'exams/answer-sheets');
  } catch (err) {
    console.error('[exams] answer sheet upload failed:', err?.message ?? err);
    throw new ApiError(502, 'The file could not be uploaded right now. Please try again.');
  }
  const old = row.answer_sheet_public_id;
  const values = { answer_sheet_url: up.secure_url, answer_sheet_public_id: up.public_id, answer_sheet_name: file.originalname };
  try {
    await sequelize.transaction(async (transaction) => {
      // the copy is claimed again under a lock: nobody took the number while the file was saved
      if (copy) values.answer_sheet_no = (await claimCopy(paper, row.enrollment_id, copy.serial_no, transaction)).serial_no;
      await row.update(values, { transaction });
    });
  } catch (err) {
    await deleteFromCloudinary(up.public_id);
    throw err;
  }
  if (old) await deleteFromCloudinary(old);
  return { enrollmentId, answerSheetNo: row.answer_sheet_no, answerSheet: { url: row.answer_sheet_url, name: row.answer_sheet_name } };
};

// The serial number of a student's question paper, picked on the award list when the hall
// supervisor did not write it (step 74). null = taken back (the number is free again).
const setPaperSerial = async (campusId, examId, paperId, enrollmentId, actor, serialNo) => {
  const row = await findMarkRow(campusId, examId, paperId, enrollmentId, actor);
  const paper = await paperOf(await findExam(campusId, examId), paperId);
  if (!paper.answer_on_paper) throw new ApiError(409, 'This paper has separate answer sheets: the hall supervisor writes their numbers');
  if (row.answer_sheet_url) throw new ApiError(409, 'Remove the attached paper first, then change its number');
  await sequelize.transaction(async (transaction) => {
    const copy = serialNo ? await claimCopy(paper, row.enrollment_id, serialNo, transaction) : null;
    await row.update({ answer_sheet_no: copy?.serial_no ?? null }, { transaction });
  });
  return { enrollmentId, answerSheetNo: row.answer_sheet_no };
};

// Extra (continuation) sheets (step 38): their checked copies were separate files (up to 10).
// Since step 57 they go in the SAME file as the answer sheet (pages counted), so a separate
// upload is refused; copies uploaded before stay and can still be removed.
const uploadExtraSheet = async () => {
  throw new ApiError(409, 'Scan the continuation sheets together with the answer sheet into one file and upload it as the answer sheet');
};

const removeExtraSheet = async (campusId, examId, paperId, enrollmentId, actor, index) => {
  const row = await findMarkRow(campusId, examId, paperId, enrollmentId, actor);
  const files = row.extra_sheet_files;
  if (!files[index]) throw new ApiError(404, 'Extra sheet not found');
  const [gone] = files.splice(index, 1);
  await row.update({ extra_sheet_files: files, extra_sheets: Math.max(row.extra_sheet_nos.length, files.length) || null });
  if (gone.publicId) await deleteFromCloudinary(gone.publicId);
  return { enrollmentId, extraSheets: row.extra_sheets, extraSheetNos: row.extra_sheet_nos, extraSheetFiles: files.map((f) => ({ url: f.url, name: f.name })) };
};

const removeAnswerSheet = async (campusId, examId, paperId, enrollmentId, actor) => {
  const row = await findMarkRow(campusId, examId, paperId, enrollmentId, actor);
  const old = row.answer_sheet_public_id;
  await row.update({ answer_sheet_url: null, answer_sheet_public_id: null, answer_sheet_name: null });
  if (old) await deleteFromCloudinary(old);
  return { enrollmentId, answerSheet: null };
};

module.exports = {
  getAwardList, saveAwardList, unlockAwardList, setPaperWeightage, awardListProgress, myAwardLists, uploadAnswerSheet, setPaperSerial, removeAnswerSheet, uploadExtraSheet, removeExtraSheet,
};
