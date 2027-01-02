// Promotion to the next session (step 60, user's rules Dec 2026):
// - opens when a final (annual) exam result of the session is PUBLISHED; the office types ONE
//   promotion percentage for every class;
// - EXAM BASED (user, 2 Jan 2027): only the classes with papers in the chosen exam are listed and
//   can be promoted; the other classes of the campus are not touched (`notInExam` names them);
// - "Promote students": overall % of that exam (its overall policy, as on the DMC) >= the percentage
//   -> enrolled in the next class of the next session; the last class reaching it -> the old
//   enrollment is marked passed_out;
// - FAILED (below it; outcome `stayed`) -> the SAME class of the NEXT session (user, 2 Jan 2027:
//   "class will be old but the session will be new");
// - NO RESULT (marks missing) = neither passed nor failed: nothing happens, no row in `promotions`,
//   the student waits in the old session until the marks are entered and is promoted then;
// - a student who repeats the class may be moved up later (re-exam passed / father's affidavit /
//   other) by Super Admin / School Admin (manage Promotion), with the reason kept.
// A student has ONE active enrollment (user, 27 Dec 2026): the old enrollment becomes `completed`
// (the record of that session: its marks, DMCs and fees stay with it; what is still owed is collected
// in the new session, fees/utils/movedOn.js), the new session gets the new active enrollment (fees, roll numbers, attendance start there). The
// student's own fee amounts (Student fees) are copied to the new enrollment. One row per student
// in `promotions`.
const { Op } = require('sequelize');
const {
  sequelize, Enrollment, Student, Section, ClassGroup, AcademicSession, Exam, Promotion, Campus, User, StudentFeeItem, FeeHead, ExamPaper, FeeChallan, FeeOpeningBalance,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { copyTimetable } = require('../../timetable/services/copyTimetable.service');
const { classResults, sessionCards } = require('../../exams/services/results.service');
const { recordsOf } = require('../../enrollments/services/enrollments.service');
const { localToday } = require('../../rota/utils/localDate');
const { statusFor } = require('../../fees/utils/feeMath');
const { ruleView, movesWith } = require('./moveRule.service');

const REASONS = { re_exam: 'Re-exam passed', affidavit: "Father's affidavit (time given)", other: 'Other' };
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const day = (d) => (d ? String(d).slice(0, 10) : null);
const sectionLabel = (s) => s?.name ?? null;

// the next session after this one that can still take enrollments (upcoming / active)
const nextSessionOf = async (session) => AcademicSession.findOne({
  where: { start_date: { [Op.gt]: session.start_date }, status: { [Op.in]: ['upcoming', 'active'] } },
  order: [['start_date', 'ASC']],
});

const classesOf = (campusId, sessionId) => ClassGroup.findAll({
  where: { campus_id: campusId, session_id: sessionId },
  include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }],
  order: [['level', 'ASC']],
});

// the section of `cls` a student of section `fromName` goes into: the same name, else the only
// section, else the first by name (the class without named sections: its unnamed section)
const sectionFor = (cls, fromName) => {
  const secs = cls?.sections ?? [];
  if (!secs.length) return null;
  const named = secs.filter((s) => s.name !== null);
  if (!named.length) return secs[0];
  return named.find((s) => fromName && s.name.toLowerCase() === String(fromName).toLowerCase())
    ?? (named.length === 1 ? named[0] : [...named].sort((a, b) => a.name.localeCompare(b.name))[0]);
};

const examLabel = (e) => ({ id: e.id, name: e.name, endDate: day(e.end_date), publishedOn: e.results_published_at ? day(new Date(e.results_published_at).toISOString()) : null });
// default exam: the newest whose name says annual / final, else the newest published
const pickExam = (exams, examId) => {
  if (examId) return exams.find((e) => e.id === examId) ?? null;
  const by = (a, b) => String(day(b.end_date) ?? '').localeCompare(String(day(a.end_date) ?? '')) || b.id - a.id;
  const sorted = [...exams].sort(by);
  return sorted.find((e) => /annual|final/i.test(e.name)) ?? sorted[0] ?? null;
};

// Everything the page shows and "Promote students" uses.
const buildPlan = async (campusId, { sessionId, examId, percent }) => {
  const campus = await Campus.findByPk(campusId, { attributes: ['id', 'name'] });
  if (!campus) throw new ApiError(404, 'Campus not found');
  const session = await AcademicSession.findByPk(sessionId);
  if (!session) throw new ApiError(404, 'Session not found');
  const exams = await Exam.findAll({ where: { campus_id: campusId, session_id: sessionId, status: 'published' } });
  const exam = pickExam(exams, examId);
  if (examId && !exam) throw new ApiError(404, 'That exam is not a published exam of this campus and session');
  const next = await nextSessionOf(session);
  // students who go to another campus (step 72: the Female Campus's boys to the Male Campus)
  const move = await ruleView(campusId, session, next);
  const base = {
    move,
    campus: { id: campus.id, name: campus.name },
    session: { id: session.id, name: session.name },
    exams: exams.map(examLabel),
    exam: exam ? examLabel(exam) : null,
    nextSession: next ? { id: next.id, name: next.name, status: next.status } : null,
  };

  const done = await Promotion.findAll({ where: { campus_id: campusId, from_session_id: sessionId } });
  const lastPercent = done.length ? num([...done].sort((a, b) => b.id - a.id)[0].policy_percent) : null;
  const policy = percent ?? lastPercent ?? (exam ? num(exam.pass_percent) : null) ?? 33;
  if (!exam) return { ...base, percent: policy, classes: [], notInExam: [], counts: null, nextClasses: [] };

  const doneBy = new Map(done.map((p) => [p.from_enrollment_id, p]));
  const classes = await classesOf(campusId, sessionId);
  // the classes that sat this exam
  const examClasses = new Set((await ExamPaper.findAll({
    where: { exam_id: exam.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true,
  })).map((p) => p.class_group_id));
  const nextClasses = next ? await classesOf(campusId, next.id) : [];
  const nextByLevel = new Map(nextClasses.map((c) => [c.level, c]));
  const levels = classes.map((c) => c.level);
  const higher = (level) => levels.filter((l) => l > level).sort((a, b) => a - b)[0] ?? null;
  // the other campus's classes of the next session, for the students who move there
  const moveClasses = move.set && next ? await classesOf(move.toCampus.id, next.id) : [];
  const moveByLevel = new Map(moveClasses.map((c) => [c.level, c]));
  // a moving student's classes: this campus below the move class, then the other campus's
  const moveLevels = move.set && move.moveLevel !== null
    ? [...levels.filter((l) => l < move.moveLevel), ...move.levels.map((l) => l.level).filter((l) => l >= move.moveLevel)]
    : [];
  const higherMoving = (level) => moveLevels.filter((l) => l > level).sort((a, b) => a - b)[0] ?? null;
  const moveName = (level) => move.levels.find((l) => l.level === level)?.name ?? 'the class';

  const enrollments = await Enrollment.findAll({
    where: {
      campus_id: campusId, session_id: sessionId,
      [Op.or]: [{ status: 'active' }, { id: { [Op.in]: [...doneBy.keys(), 0] } }],
    },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'] },
      { model: Section, as: 'section', attributes: ['id', 'name'] },
    ],
    order: [['class_no', 'ASC']],
  });
  // the new enrollments already made (for the "done" rows)
  const toIds = done.map((p) => p.to_enrollment_id).filter(Boolean);
  const toRows = toIds.length ? await Enrollment.findAll({
    where: { id: toIds },
    include: [{ model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] }, { model: Section, as: 'section', attributes: ['id', 'name'] }],
  }) : [];
  const toBy = new Map(toRows.map((e) => [e.id, e]));
  const campusName = new Map([[campus.id, campus.name], ...move.campuses.map((c) => [c.id, c.name])]);
  const userIds = [...new Set(done.map((p) => p.changed_by).filter(Boolean))];
  const users = userIds.length ? await User.findAll({ where: { id: userIds }, attributes: ['id', 'first_name', 'last_name', 'gender'] }) : [];
  const userName = new Map(users.map((u) => [u.id, [u.first_name, u.last_name].filter(Boolean).join(' ')]));

  const out = [];
  const notInExam = [];
  // waiting = still to promote; wait = no result yet, so not part of "Promote students"
  const counts = { promote: 0, stay: 0, passed_out: 0, wait: 0, done: 0, waiting: 0, moving: 0 };
  for (const cls of classes) {
    const mine = enrollments.filter((e) => e.class_group_id === cls.id);
    if (!mine.length) continue;
    const res = examClasses.has(cls.id) ? await classResults(exam, cls.id).catch(() => null) : null;
    // no papers in this exam, or the whole class was left out of it: nothing to promote by
    if (!examClasses.has(cls.id) || (res && !res.rows.length)) {
      const active = mine.filter((e) => e.status === 'active').length;
      if (active) notInExam.push({ classGroupId: cls.id, className: cls.name, students: active });
      continue;
    }
    const sheet = res && res.rows.length ? await sessionCards(exam, cls.id, res).catch(() => null) : null;
    const nextLevel = higher(cls.level);
    const upClass = nextLevel === null ? null : nextByLevel.get(nextLevel) ?? null;
    const sameClass = nextByLevel.get(cls.level) ?? null;
    const rows = mine.map((e) => {
      const overall = sheet?.cards?.[e.id]?.overall ?? null;
      const result = overall?.result ?? null;
      const pct = overall && result !== 'pending' ? num(overall.percent) : null;
      const noResult = pct === null;
      const moving = movesWith(move, e.student);
      const upLevel = moving ? higherMoving(cls.level) : nextLevel;
      // stay = failed: the same class of the next session; wait = no result: nothing happens yet
      const plan = noResult ? 'wait' : pct < policy ? 'stay' : upLevel === null ? 'passed_out' : 'promote';
      const goLevel = plan === 'promote' ? upLevel : plan === 'stay' ? cls.level : null;
      // into the other campus: a moving student whose class there is its move class or above
      const away = moving && goLevel !== null && goLevel >= move.moveLevel;
      const targetCls = goLevel === null ? null
        : away ? moveByLevel.get(goLevel) ?? null
          : plan === 'stay' ? sameClass
            : moving ? nextByLevel.get(goLevel) ?? null : upClass;
      const sec = targetCls ? sectionFor(targetCls, e.section?.name) : null;
      const missing = goLevel === null || targetCls ? null
        : away ? `${moveName(goLevel)} at ${move.toCampus.name}`
          : plan === 'stay' ? cls.name : `class after ${cls.name}`;
      const noted = doneBy.get(e.id);
      // only noted as stayed, never put into the next session (an earlier version): still to do
      const open = noted?.outcome === 'stayed' && !noted.to_enrollment_id && e.status === 'active';
      const p = open ? null : noted;
      const to = p?.to_enrollment_id ? toBy.get(p.to_enrollment_id) : null;
      if (p) counts.done += 1;
      else { counts[plan] += 1; if (plan !== 'wait') counts.waiting += 1; if (away) counts.moving += 1; }
      return {
        enrollmentId: e.id,
        classNo: e.class_no,
        student: { id: e.student?.id, fullName: e.student?.full_name, fatherName: e.student?.father_name, grNo: e.student?.gr_no, gender: e.student?.gender ?? null },
        // goes with the campus rule (may be moved up into the other campus's classes later)
        moving,
        away,
        missing,
        sectionName: sectionLabel(e.section),
        percent: pct,
        result,
        noResult,
        plan,
        // where "Promote students" puts them; null + plan promote / stay = the class is missing in the next session
        target: targetCls ? {
          classGroupId: targetCls.id, className: targetCls.name, sectionId: sec?.id ?? null, sectionName: sectionLabel(sec),
          campusId: targetCls.campus_id,
          campusName: away ? move.toCampus.name : null,
        } : null,
        done: p ? {
          id: p.id,
          outcome: p.outcome,
          percent: num(p.percent),
          policyPercent: num(p.policy_percent),
          to: to ? {
            enrollmentId: to.id, className: to.classGroup?.name ?? null, sectionName: sectionLabel(to.section),
            campusName: to.campus_id !== campus.id ? campusName.get(to.campus_id) ?? 'another campus' : null,
          } : null,
          changed: p.changed_reason ? {
            reason: p.changed_reason, reasonLabel: REASONS[p.changed_reason], note: p.changed_note,
            by: userName.get(p.changed_by) ?? null, at: p.changed_at,
          } : null,
        } : null,
      };
    });
    out.push({
      classGroupId: cls.id,
      className: cls.name,
      level: cls.level,
      last: nextLevel === null,
      upClass: upClass ? { id: upClass.id, name: upClass.name } : null,
      upMissing: nextLevel !== null && !upClass && Boolean(next),
      hasResult: rows.some((r) => !r.noResult),
      rows,
    });
  }
  return {
    ...base,
    percent: policy,
    lastPercent,
    classes: out,
    notInExam,
    counts,
    // classes of the next session (the "Move up" dialog lists them)
    nextClasses: nextClasses.map((c) => ({
      id: c.id, name: c.name, level: c.level,
      sections: (c.sections ?? []).filter((s) => s.name !== null).map((s) => ({ id: s.id, name: s.name })),
    })),
    // the other campus's classes a moving student may be moved into ("Change class")
    moveClasses: moveClasses.filter((c) => c.level >= (move.moveLevel ?? Infinity)).map((c) => ({
      id: c.id, name: c.name, level: c.level, campusId: c.campus_id, campusName: move.toCampus.name,
      sections: (c.sections ?? []).filter((s) => s.name !== null).map((s) => ({ id: s.id, name: s.name })),
    })),
  };
};

const preview = (campusId, q) => buildPlan(campusId, q);

// Puts students into the next session: closes the old enrollment, makes the new one (class number
// after the last one of the section) and copies the student's own fee amounts. One transaction.
const mover = async ({ fromIds, toSession, userId, transaction }) => {
  const closeOld = (enrollmentId, reason) => Enrollment.update({
    status: 'completed', status_reason: reason.slice(0, 255), status_changed_by: userId, status_changed_at: new Date(),
  }, { where: { id: enrollmentId, status: 'active' }, transaction });
  // the student's own fee amounts go with them (a one-time amount already charged stays behind)
  const own = await StudentFeeItem.findAll({
    where: { enrollment_id: fromIds },
    include: [{ model: FeeHead, as: 'feeHead', attributes: ['id', 'name', 'frequency', 'is_active'] }],
    transaction,
  });
  // a student moving to another campus: the other campus's fee head of the same name (none = not copied)
  const headsAt = new Map();
  const headAt = async (toCampusId, head) => {
    if (!headsAt.has(toCampusId)) {
      const rows = await FeeHead.findAll({ where: { campus_id: toCampusId, is_active: true }, attributes: ['id', 'name'], transaction });
      headsAt.set(toCampusId, new Map(rows.map((h) => [String(h.name).trim().toLowerCase(), h.id])));
    }
    return head ? headsAt.get(toCampusId).get(String(head.name).trim().toLowerCase()) ?? null : null;
  };
  const copyOwn = async (fromId, toId, toCampusId) => {
    for (const o of own.filter((x) => x.enrollment_id === fromId)) {
      if (o.feeHead && o.feeHead.is_active === false) continue;
      if (o.feeHead?.frequency === 'once' && o.charged_challan_id) continue;
      const headId = toCampusId === o.campus_id ? o.fee_head_id : await headAt(toCampusId, o.feeHead);
      if (!headId) continue;
      await StudentFeeItem.findOrCreate({
        where: { enrollment_id: toId, fee_head_id: headId },
        defaults: { campus_id: toCampusId, session_id: toSession, amount: o.amount, note: o.note, updated_by: userId },
        transaction,
      });
    }
  };
  const nextNo = new Map();
  const classNoFor = async (toCampusId, classGroupId, sectionId) => {
    const k = `${toCampusId}-${classGroupId}-${sectionId}`;
    if (!nextNo.has(k)) {
      const max = await Enrollment.max('class_no', { where: { campus_id: toCampusId, session_id: toSession, class_group_id: classGroupId, section_id: sectionId }, transaction });
      nextNo.set(k, (max || 0) + 1);
    }
    const n = nextNo.get(k);
    nextNo.set(k, n + 1);
    return n;
  };
  const enroll = async ({ studentId, fromId, toCampusId, classGroupId, sectionId, reason }) => {
    const created = await Enrollment.create({
      campus_id: toCampusId, session_id: toSession, student_id: studentId,
      class_group_id: classGroupId, section_id: sectionId,
      class_no: await classNoFor(toCampusId, classGroupId, sectionId), status: 'active',
    }, { transaction });
    await closeOld(fromId, reason);
    await copyOwn(fromId, created.id, toCampusId);
    return created;
  };
  return { closeOld, enroll };
};

// "Promote students": every student of the exam's classes with a result and not done yet, in one
// transaction: passed -> the next class, failed -> the same class, both of the next session.
// classGroupIds = only those classes (client, 31 Dec 2026: the office chooses which classes go to
// the next session now; the others stay in this session and are promoted later); none = every class.
const promote = async (campusId, { sessionId, examId, percent, classGroupIds }, userId) => {
  const plan = await buildPlan(campusId, { sessionId, examId, percent });
  if (!plan.exam) throw new ApiError(409, 'Promotion opens when the final (annual) exam result is published');
  if (!plan.nextSession) throw new ApiError(409, `There is no next session after ${plan.session.name}: add it first (Academic sessions)`);
  const exam = await Exam.findByPk(plan.exam.id);
  const chosen = classGroupIds?.length ? new Set(classGroupIds.map(Number)) : null;
  if (chosen) {
    const unknown = [...chosen].filter((id) => !plan.classes.some((c) => c.classGroupId === id));
    if (unknown.length) throw new ApiError(422, `A ticked class did not sit ${plan.exam.name}: only the classes of the exam can be promoted`);
  }
  const open = plan.classes.filter((c) => !chosen || chosen.has(c.classGroupId))
    .flatMap((c) => c.rows.filter((r) => !r.done).map((r) => ({ ...r, cls: c })));
  const waiting = open.filter((r) => r.plan !== 'wait');
  const noResult = open.length - waiting.length;
  if (!waiting.length && noResult) {
    throw new ApiError(409, `${noResult} student${noResult === 1 ? ' has' : 's have'} no result in ${plan.exam.name} yet: enter the missing marks first`);
  }
  if (!waiting.length) throw new ApiError(409, chosen ? 'The ticked classes are already promoted' : `Every student of the classes of ${plan.exam.name} is already promoted`);
  const missing = [...new Set(waiting.filter((r) => r.missing).map((r) => (r.away ? r.missing : `${r.missing} at ${plan.campus.name}`)))];
  if (missing.length) {
    throw new ApiError(409, `${plan.nextSession.name} has no ${missing.join(', ')} yet: copy or add the classes of ${plan.nextSession.name} first (Classes)`);
  }
  const noSection = waiting.filter((r) => r.target && !r.target.sectionId);
  if (noSection.length) throw new ApiError(409, `${noSection[0].target.className} (${plan.nextSession.name}) has no section yet: add one first (Classes)`);

  const today = localToday();
  const toSession = plan.nextSession.id;
  const result = { promoted: 0, stayed: 0, passedOut: 0, noResult, moved: 0, movedTo: plan.move.toCampus?.name ?? null, skipped: [] };
  await sequelize.transaction(async (transaction) => {
    const { closeOld, enroll } = await mover({ fromIds: waiting.map((r) => r.enrollmentId), toSession, userId, transaction });
    // students who already have an enrollment in the next session (enrolled by hand) keep it; their
    // old enrollment is closed all the same (one active enrollment)
    const going = waiting.filter((r) => r.plan !== 'passed_out').map((r) => r.student.id);
    const already = going.length ? await Enrollment.findAll({
      where: { session_id: toSession, student_id: going }, attributes: ['id', 'student_id', 'class_group_id'],
      include: [{ model: ClassGroup, as: 'classGroup', attributes: ['level'] }], transaction,
    }) : [];
    const has = new Map(already.map((e) => [e.student_id, e]));
    // one row per student; a student only noted as stayed (earlier version) keeps the same row
    const noted = new Map((await Promotion.findAll({ where: { from_enrollment_id: waiting.map((r) => r.enrollmentId) }, transaction }))
      .map((p) => [p.from_enrollment_id, p]));
    const note = async (r, outcome, toEnrollmentId) => {
      const values = {
        campus_id: campusId, from_session_id: sessionId, to_session_id: toSession, exam_id: exam.id,
        student_id: r.student.id, from_enrollment_id: r.enrollmentId, to_enrollment_id: toEnrollmentId,
        percent: r.percent, policy_percent: plan.percent, outcome, created_by: userId,
      };
      const row = noted.get(r.enrollmentId);
      if (row) await row.update(values, { transaction });
      else await Promotion.create(values, { transaction });
    };
    for (const r of waiting) {
      if (r.plan === 'passed_out') {
        await Enrollment.update({
          status: 'passed_out', left_on: today,
          status_reason: `Passed out: ${exam.name} ${r.percent}%`.slice(0, 255),
          status_changed_by: userId, status_changed_at: new Date(),
        }, { where: { id: r.enrollmentId }, transaction });
        await note(r, 'passed_out', null);
        result.passedOut += 1;
        continue;
      }
      if (has.has(r.student.id)) {
        const there = has.get(r.student.id);
        result.skipped.push(`${r.student.fullName} (already enrolled in ${plan.nextSession.name})`);
        await closeOld(r.enrollmentId, `Moved on to ${plan.nextSession.name} (enrolled there before promotion)`);
        await note(r, (there.classGroup?.level ?? 0) > r.cls.level ? 'promoted' : 'stayed', there.id);
        continue;
      }
      const up = r.plan === 'promote';
      const at = r.away ? ` at ${r.target.campusName}` : '';
      const created = await enroll({
        studentId: r.student.id, fromId: r.enrollmentId, toCampusId: r.target.campusId ?? campusId,
        classGroupId: r.target.classGroupId, sectionId: r.target.sectionId,
        reason: `${up ? 'Promoted to' : 'Repeats'} ${r.target.className}${at} (${plan.nextSession.name}): ${exam.name} ${r.percent}%`,
      });
      await note(r, up ? 'promoted' : 'stayed', created.id);
      if (up) result.promoted += 1; else result.stayed += 1;
      if (r.away) result.moved += 1;
    }
    // the new session's classes that have no timetable yet get the old session's
    const campuses = [...new Set(waiting.filter((r) => r.target).map((r) => r.target.campusId ?? campusId))];
    result.timetable = await copyTimetables(campuses, toSession, transaction);
  });
  return result;
};

// The timetable follows the students into the next session: its classes without lessons get the
// lessons of the same class of the session before, at every campus students went to (never
// overwritten; timetable/services/copyTimetable.service.js). -> { classes, lessons, open } (open =
// lessons left without their teacher) or null when nothing was copied.
const copyTimetables = async (campusIds, toSessionId, transaction) => {
  const out = { classes: 0, lessons: 0, open: [] };
  for (const id of campusIds) {
    const r = await copyTimetable({ campusId: Number(id), toSessionId, transaction });
    out.classes += r.classes;
    out.lessons += r.lessons;
    out.open.push(...r.open);
  }
  return out.classes ? out : null;
};

// A student who repeats the class (failed): moved up after a re-exam / the father's affidavit / other
// reason. The enrollment they have in the next session goes into a higher class there (default the
// next one), or the student is passed out when it was the last class.
const moveUp = async (campusId, promotionId, { reason, note, classGroupId, sectionId, passOut }, userId) => {
  const p = await Promotion.findOne({ where: { id: promotionId, campus_id: campusId } });
  if (!p) throw new ApiError(404, 'Promotion record not found');
  if (p.outcome !== 'stayed') throw new ApiError(409, 'Only a student who repeats the class can be moved up');
  if (!REASONS[reason]) throw new ApiError(422, 'Choose the reason: re-exam, affidavit or other');
  if (reason === 'other' && !String(note ?? '').trim()) throw new ApiError(422, 'Write the reason');
  const from = await Enrollment.findByPk(p.from_enrollment_id, {
    include: [{ model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] }, { model: Student, as: 'student', attributes: ['id', 'gender'] }],
  });
  if (!p.to_enrollment_id) throw new ApiError(409, 'This student is not in the next session yet: use "Promote students" first');
  const to = await Enrollment.findByPk(p.to_enrollment_id);
  if (!from || !to) throw new ApiError(409, 'The enrollment of the student is missing: enroll the student by hand');
  if (to.status !== 'active') throw new ApiError(409, 'The student is not active any more (left, transferred or enrolled elsewhere)');
  const toSession = to.session_id;
  // the campus rule: a moving student may go into the other campus's classes (its move class or above)
  const move = await ruleView(campusId, { id: from.session_id }, { id: toSession });
  const moving = movesWith(move, from.student);
  const changed = { changed_reason: reason, changed_note: String(note ?? '').trim().slice(0, 300) || null, changed_by: userId, changed_at: new Date() };

  if (passOut) {
    const higher = await ClassGroup.findOne({ where: { campus_id: campusId, session_id: from.session_id, level: { [Op.gt]: from.classGroup.level } } });
    const higherThere = moving && move.levels.some((l) => l.level > from.classGroup.level && l.level >= move.moveLevel);
    if (higher || higherThere) throw new ApiError(422, 'Only a student of the last class can pass out');
    // own fee amounts were copied there at promotion: they go with it
    const records = (await recordsOf(to.id)).records.filter((x) => x.key !== 'ownFees');
    if (records.length) throw new ApiError(409, `The student already has records in the next session (${records.map((x) => x.label).join(', ')}): change it by hand`);
    await sequelize.transaction(async (transaction) => {
      await StudentFeeItem.destroy({ where: { enrollment_id: to.id }, transaction });
      await Enrollment.destroy({ where: { id: to.id }, transaction });
      await Enrollment.update({
        status: 'passed_out', left_on: localToday(), status_reason: `Passed out: ${REASONS[reason]}${changed.changed_note ? ` (${changed.changed_note})` : ''}`.slice(0, 255),
        status_changed_by: userId, status_changed_at: new Date(),
      }, { where: { id: from.id }, transaction });
      await p.update({ ...changed, outcome: 'passed_out', to_enrollment_id: null }, { transaction });
    });
    return { outcome: 'passed_out' };
  }

  const cls = await ClassGroup.findOne({
    where: { id: classGroupId, campus_id: moving ? [campusId, move.toCampus.id] : campusId, session_id: toSession },
    include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }],
  });
  if (!cls) throw new ApiError(404, 'Class not found in the next session of this campus');
  if (cls.level <= from.classGroup.level) throw new ApiError(422, `Choose a class above ${from.classGroup.name}`);
  if (cls.campus_id !== Number(campusId) && cls.level < move.moveLevel) {
    throw new ApiError(422, `${move.toCampus.name} takes ${move.whoLabel.toLowerCase()} from ${move.moveClassName ?? 'its lowest class'}`);
  }
  // into a class of another campus: the enrollment moves campus, so it must have no records yet
  const campusChanges = cls.campus_id !== to.campus_id;
  if (campusChanges) {
    // own fee amounts move with it (below)
    const records = (await recordsOf(to.id)).records.filter((x) => x.key !== 'ownFees');
    if (records.length) throw new ApiError(409, `The student already has records in the next session (${records.map((x) => x.label).join(', ')}): change it by hand`);
  }
  const named = cls.sections.filter((s) => s.name !== null);
  const section = sectionId ? named.find((s) => s.id === sectionId) : named.length ? (named.length === 1 ? named[0] : null) : cls.sections[0];
  if (!section) throw new ApiError(422, named.length ? 'Choose the section' : 'This class has no section yet: add one first (Classes)');
  const elsewhere = campusChanges || cls.campus_id !== Number(campusId) ? (move.toCampus?.id === cls.campus_id ? move.toCampus.name : null) : null;
  const answer = { outcome: 'promoted', className: cls.name, sectionName: section.name, campusName: elsewhere };
  await sequelize.transaction(async (transaction) => {
    const max = await Enrollment.max('class_no', { where: { campus_id: cls.campus_id, session_id: to.session_id, class_group_id: cls.id, section_id: section.id }, transaction });
    await Enrollment.update({ campus_id: cls.campus_id, class_group_id: cls.id, section_id: section.id, class_no: (max || 0) + 1 }, { where: { id: to.id }, transaction });
    if (campusChanges) {
      // own fee amounts: the other campus's fee head of the same name, else dropped
      const items = await StudentFeeItem.findAll({ where: { enrollment_id: to.id }, include: [{ model: FeeHead, as: 'feeHead', attributes: ['id', 'name'] }], transaction });
      if (items.length) {
        const heads = await FeeHead.findAll({ where: { campus_id: cls.campus_id, is_active: true }, attributes: ['id', 'name'], transaction });
        const byName = new Map(heads.map((h) => [String(h.name).trim().toLowerCase(), h.id]));
        for (const it of items) {
          const headId = it.feeHead ? byName.get(String(it.feeHead.name).trim().toLowerCase()) : null;
          if (headId) await it.update({ fee_head_id: headId, campus_id: cls.campus_id }, { transaction });
          else await it.destroy({ transaction });
        }
      }
    }
    await p.update({ ...changed, outcome: 'promoted' }, { transaction });
  });
  return answer;
};

// The challans of an enrollment that an undo may remove: none ever had a payment (voided ones too)
// and no one-time amount of another enrollment was charged on them. Dues of the old session carried
// into them are no reason: they are owed again on their own challans. { ok, ids, why }
const removableChallans = async (enrollmentId) => {
  const rows = await sequelize.query('SELECT id FROM fee_challans WHERE enrollment_id = :id',
    { replacements: { id: enrollmentId }, type: sequelize.QueryTypes.SELECT });
  const ids = rows.map((r) => r.id);
  if (!ids.length) return { ok: true, ids, why: null };
  const one = (sql) => sequelize.query(sql, { replacements: { ids, id: enrollmentId }, type: sequelize.QueryTypes.SELECT }).then((r) => Number(r[0].n));
  const [paid, once] = await Promise.all([
    one('SELECT COUNT(*) n FROM fee_payments WHERE challan_id IN (:ids)'),
    one('SELECT COUNT(*) n FROM student_fee_items WHERE charged_challan_id IN (:ids) AND enrollment_id <> :id'),
  ]);
  const why = paid ? 'a payment was received' : once ? 'other dues were charged on them' : null;
  return { ok: !why, ids, why };
};

// "Undo promotion" for whole classes: each promoted student's enrollment of the next session is
// removed (only while it has no records: own fee amounts copied at promotion go with it) and the old
// one is active again; the same for who repeats the class.
// One transaction; a student whose new enrollment has records, or who was enrolled in the next
// session by hand before the promotion, stops the whole undo (409 naming them).
const undo = async (campusId, { sessionId, classGroupIds }, userId) => {
  const done = await Promotion.findAll({
    where: { campus_id: campusId, from_session_id: sessionId },
  });
  const froms = done.length ? await Enrollment.findAll({
    where: { id: done.map((p) => p.from_enrollment_id), class_group_id: classGroupIds },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
    ],
  }) : [];
  const fromBy = new Map(froms.map((e) => [e.id, e]));
  const rows = done.filter((p) => fromBy.has(p.from_enrollment_id));
  if (!rows.length) throw new ApiError(409, 'Nobody of these classes has been promoted');

  const blocked = [];
  const plan = [];
  for (const p of rows) {
    const from = fromBy.get(p.from_enrollment_id);
    const name = `${from.student?.full_name ?? 'A student'} (${from.classGroup?.name ?? ''})`;
    if (p.outcome === 'stayed' && !p.to_enrollment_id) { plan.push({ p, from, to: null, stayed: true, challanIds: [] }); continue; }
    if (!['completed', 'passed_out'].includes(from.status)) { blocked.push(`${name}: the ${from.classGroup?.name ?? ''} enrollment was changed by hand`); continue; }
    const to = p.to_enrollment_id ? await Enrollment.findByPk(p.to_enrollment_id) : null;
    // one active enrollment: anything else active (not the one being removed) stops it
    const otherActive = await Enrollment.findOne({
      where: { student_id: from.student_id, status: 'active', id: { [Op.notIn]: [from.id, to?.id ?? 0] } },
    });
    if (otherActive) { blocked.push(`${name}: is active in another enrollment`); continue; }
    if (to) {
      // enrolled in the next session by hand before the promotion: not ours to remove
      if (new Date(to.createdAt) < new Date(new Date(p.createdAt).getTime() - 5000)) {
        blocked.push(`${name}: was enrolled in the next session by hand before the promotion`);
        continue;
      }
      // unpaid challans made on the new enrollment (never any payment, nothing carried into them)
      // are removed with it; anything else stops the undo
      const challans = await removableChallans(to.id);
      const records = (await recordsOf(to.id)).records
        .filter((x) => x.key !== 'ownFees' && !(x.key === 'feeChallans' && challans.ok));
      if (records.length) {
        const why = records.map((x) => (x.key === 'feeChallans' ? `${x.count} fee challans (${challans.why})` : `${x.count} ${x.label}`));
        blocked.push(`${name}: ${why.join(', ')} in the next session`);
        continue;
      }
      plan.push({ p, from, to, challanIds: challans.ids });
      continue;
    }
    plan.push({ p, from, to: null, challanIds: [] });
  }
  if (blocked.length) {
    const more = blocked.length > 6 ? ` and ${blocked.length - 6} more` : '';
    throw new ApiError(409, `Nothing was undone. ${blocked.slice(0, 6).join('; ')}${more}`);
  }

  const result = {
    undone: 0,
    classes: [...new Set(plan.map((x) => x.from.classGroup?.name).filter(Boolean))],
    challansRemoved: plan.reduce((n, x) => n + x.challanIds.length, 0),
  };
  await sequelize.transaction(async (transaction) => {
    for (const { p, from, to, stayed, challanIds } of plan) {
      await p.destroy({ transaction });
      if (stayed) continue;
      if (challanIds.length) {
        // the old session's dues they carried are owed again on their own challans (like a cancel)
        const carried = await FeeChallan.findAll({ where: { carried_to_challan_id: challanIds, enrollment_id: { [Op.ne]: to.id } }, transaction });
        for (const c of carried) await c.update({ status: statusFor(c.total_amount, c.paid_amount), carried_to_challan_id: null }, { transaction });
        await FeeOpeningBalance.update({ carried_challan_id: null }, { where: { carried_challan_id: challanIds }, transaction });
        await sequelize.query('UPDATE fee_challans SET carried_to_challan_id = NULL WHERE id IN (:ids)', { replacements: { ids: challanIds }, transaction });
        await sequelize.query('DELETE FROM fee_challan_items WHERE challan_id IN (:ids)', { replacements: { ids: challanIds }, transaction });
        await sequelize.query('DELETE FROM fee_challans WHERE id IN (:ids)', { replacements: { ids: challanIds }, transaction });
      }
      if (to) {
        await StudentFeeItem.destroy({ where: { enrollment_id: to.id }, transaction });
        await Enrollment.destroy({ where: { id: to.id }, transaction });
      }
      await Enrollment.update({
        status: 'active', left_on: null, status_reason: 'Promotion undone',
        status_changed_by: userId, status_changed_at: new Date(),
      }, { where: { id: from.id }, transaction });
      result.undone += 1;
    }
  });
  return result;
};

module.exports = { preview, promote, moveUp, undo, REASONS };
