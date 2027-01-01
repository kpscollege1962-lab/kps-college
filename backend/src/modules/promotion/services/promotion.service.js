// Promotion to the next session (step 60, user's rules Dec 2026):
// - opens when a final (annual) exam result of the session is PUBLISHED; the office types ONE
//   promotion percentage for every class;
// - "Promote students": overall % of that exam (its overall policy, as on the DMC) >= the percentage
//   -> enrolled in the next class of the next session; below it (or no result) -> enrolled again in
//   the same class; the last class reaching it -> the old enrollment is marked passed_out;
// - a student who stayed may be moved up later (re-exam passed / father's affidavit / other) by
//   Super Admin / School Admin (manage Promotion), with the reason kept.
// A student has ONE active enrollment (user, 27 Dec 2026): the old enrollment becomes `completed`
// (the record of that session: its marks, DMCs and fees stay with it and still work), the new
// session gets the new active enrollment (fees, roll numbers, attendance start there). The
// student's own fee amounts (Student fees) are copied to the new enrollment. One row per student
// in `promotions`.
const { Op } = require('sequelize');
const {
  sequelize, Enrollment, Student, Section, ClassGroup, AcademicSession, Exam, Promotion, Campus, User, StudentFeeItem, FeeHead,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { classResults, sessionCards } = require('../../exams/services/results.service');
const { recordsOf } = require('../../enrollments/services/enrollments.service');
const { localToday } = require('../../rota/utils/localDate');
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
  if (!exam) return { ...base, percent: policy, classes: [], counts: null, nextClasses: [] };

  const doneBy = new Map(done.map((p) => [p.from_enrollment_id, p]));
  const classes = await classesOf(campusId, sessionId);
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
  const counts = { promote: 0, stay: 0, passed_out: 0, noResult: 0, done: 0, waiting: 0, moving: 0 };
  for (const cls of classes) {
    const mine = enrollments.filter((e) => e.class_group_id === cls.id);
    if (!mine.length) continue;
    const res = await classResults(exam, cls.id).catch(() => null);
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
      const plan = noResult || pct < policy ? 'stay' : upLevel === null ? 'passed_out' : 'promote';
      const goLevel = plan === 'promote' ? upLevel : plan === 'stay' ? cls.level : null;
      // into the other campus: a moving student whose class is its move class or above
      const away = moving && goLevel !== null && goLevel >= move.moveLevel;
      const targetCls = goLevel === null ? null
        : away ? moveByLevel.get(goLevel) ?? null
          : plan === 'promote' ? (moving ? nextByLevel.get(goLevel) ?? null : upClass) : sameClass;
      const sec = targetCls ? sectionFor(targetCls, e.section?.name) : null;
      const missing = plan === 'passed_out' || targetCls ? null
        : away ? `${moveName(goLevel)} at ${move.toCampus.name}`
          : plan === 'promote' ? `the class after ${cls.name}` : cls.name;
      const p = doneBy.get(e.id);
      const to = p?.to_enrollment_id ? toBy.get(p.to_enrollment_id) : null;
      if (p) counts.done += 1;
      else { counts.waiting += 1; counts[plan] += 1; if (noResult) counts.noResult += 1; if (away) counts.moving += 1; }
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
        target: plan === 'passed_out' ? null : targetCls ? {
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
      sameMissing: !sameClass && Boolean(next),
      hasResult: Boolean(res?.rows.length),
      rows,
    });
  }
  return {
    ...base,
    percent: policy,
    lastPercent,
    classes: out,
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

// "Promote students": every student of the campus + session not promoted yet, in one transaction.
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
    if (unknown.length) throw new ApiError(422, 'A ticked class is not a class of this campus and session (or has no students)');
  }
  const waiting = plan.classes.filter((c) => !chosen || chosen.has(c.classGroupId))
    .flatMap((c) => c.rows.filter((r) => !r.done).map((r) => ({ ...r, cls: c })));
  if (!waiting.length) throw new ApiError(409, chosen ? 'The ticked classes are already promoted' : 'Every student of this campus is already promoted');
  const missing = [...new Set(waiting.filter((r) => r.missing).map((r) => (r.away ? r.missing : `${r.missing} at ${plan.campus.name}`)))];
  if (missing.length) {
    throw new ApiError(409, `${plan.nextSession.name} has no ${missing.join(', ')} yet: copy or add the classes of ${plan.nextSession.name} first (Classes)`);
  }
  const noSection = waiting.filter((r) => r.target && !r.target.sectionId);
  if (noSection.length) throw new ApiError(409, `${noSection[0].target.className} (${plan.nextSession.name}) has no section yet: add one first (Classes)`);

  const today = localToday();
  const toSession = plan.nextSession.id;
  const result = { promoted: 0, stayed: 0, passedOut: 0, moved: 0, movedTo: plan.move.toCampus?.name ?? null, skipped: [] };
  await sequelize.transaction(async (transaction) => {
    // students who already have an enrollment in the next session (enrolled by hand) keep it; their
    // old enrollment is closed all the same (one active enrollment)
    const studentIds = waiting.map((r) => r.student.id);
    const already = await Enrollment.findAll({
      where: { session_id: toSession, student_id: studentIds }, attributes: ['id', 'student_id', 'class_group_id'],
      include: [{ model: ClassGroup, as: 'classGroup', attributes: ['level'] }], transaction,
    });
    const has = new Map(already.map((e) => [e.student_id, e]));
    const closeOld = (r, reason) => Enrollment.update({
      status: 'completed', status_reason: reason.slice(0, 255), status_changed_by: userId, status_changed_at: new Date(),
    }, { where: { id: r.enrollmentId, status: 'active' }, transaction });
    // the student's own fee amounts go with them (a one-time amount already charged stays behind)
    const own = await StudentFeeItem.findAll({
      where: { enrollment_id: waiting.map((r) => r.enrollmentId) },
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
    for (const r of waiting) {
      const fromLevel = r.cls.level;
      if (has.has(r.student.id)) {
        const there = has.get(r.student.id);
        result.skipped.push(`${r.student.fullName} (already enrolled in ${plan.nextSession.name})`);
        await closeOld(r, `Moved on to ${plan.nextSession.name} (enrolled there before promotion)`);
        await Promotion.create({
          campus_id: campusId, from_session_id: sessionId, to_session_id: toSession, exam_id: exam.id,
          student_id: r.student.id, from_enrollment_id: r.enrollmentId, to_enrollment_id: there.id,
          percent: r.percent, policy_percent: plan.percent,
          outcome: (there.classGroup?.level ?? 0) > fromLevel ? 'promoted' : 'stayed', created_by: userId,
        }, { transaction });
        continue;
      }
      let toEnrollmentId = null;
      if (r.plan === 'passed_out') {
        await Enrollment.update({
          status: 'passed_out', left_on: today,
          status_reason: `Passed out: ${exam.name} ${r.percent}%`.slice(0, 255),
          status_changed_by: userId, status_changed_at: new Date(),
        }, { where: { id: r.enrollmentId }, transaction });
        result.passedOut += 1;
      } else {
        const toCampusId = r.target.campusId ?? campusId;
        const created = await Enrollment.create({
          campus_id: toCampusId, session_id: toSession, student_id: r.student.id,
          class_group_id: r.target.classGroupId, section_id: r.target.sectionId,
          class_no: await classNoFor(toCampusId, r.target.classGroupId, r.target.sectionId), status: 'active',
        }, { transaction });
        toEnrollmentId = created.id;
        const at = r.away ? ` at ${r.target.campusName}` : '';
        await closeOld(r, r.plan === 'promote'
          ? `Promoted to ${r.target.className}${at} (${plan.nextSession.name}): ${exam.name} ${r.percent}%`
          : `Stays in ${r.target.className}${at} (${plan.nextSession.name}): ${exam.name} ${r.percent ?? 'no result'}${r.percent === null ? '' : '%'}`);
        await copyOwn(r.enrollmentId, created.id, toCampusId);
        if (r.plan === 'promote') result.promoted += 1; else result.stayed += 1;
        if (r.away) result.moved += 1;
      }
      await Promotion.create({
        campus_id: campusId, from_session_id: sessionId, to_session_id: toSession, exam_id: exam.id,
        student_id: r.student.id, from_enrollment_id: r.enrollmentId, to_enrollment_id: toEnrollmentId,
        percent: r.percent, policy_percent: plan.percent,
        outcome: r.plan === 'promote' ? 'promoted' : r.plan === 'stay' ? 'stayed' : 'passed_out',
        created_by: userId,
      }, { transaction });
    }
  });
  return result;
};

// A student who stayed: moved up after a re-exam / the father's affidavit / other reason. Into a
// higher class of the next session (default the next one), or passed out when it was the last class.
const moveUp = async (campusId, promotionId, { reason, note, classGroupId, sectionId, passOut }, userId) => {
  const p = await Promotion.findOne({ where: { id: promotionId, campus_id: campusId } });
  if (!p) throw new ApiError(404, 'Promotion record not found');
  if (p.outcome !== 'stayed') throw new ApiError(409, 'Only a student who stayed in the old class can be moved up');
  if (!REASONS[reason]) throw new ApiError(422, 'Choose the reason: re-exam, affidavit or other');
  if (reason === 'other' && !String(note ?? '').trim()) throw new ApiError(422, 'Write the reason');
  const from = await Enrollment.findByPk(p.from_enrollment_id, {
    include: [{ model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] }, { model: Student, as: 'student', attributes: ['id', 'gender'] }],
  });
  const to = p.to_enrollment_id ? await Enrollment.findByPk(p.to_enrollment_id) : null;
  if (!from || !to) throw new ApiError(409, 'The enrollment of the next session is missing: enroll the student by hand');
  if (to.status !== 'active') throw new ApiError(409, 'The student is not active in the next session any more');
  // the campus rule: a moving student may go into the other campus's classes (its move class or above)
  const move = await ruleView(campusId, { id: from.session_id }, { id: to.session_id });
  const moving = movesWith(move, from.student);
  const changed = { changed_reason: reason, changed_note: String(note ?? '').trim().slice(0, 300) || null, changed_by: userId, changed_at: new Date() };

  if (passOut) {
    const higher = await ClassGroup.findOne({ where: { campus_id: campusId, session_id: from.session_id, level: { [Op.gt]: from.classGroup.level } } });
    const higherThere = moving && move.levels.some((l) => l.level > from.classGroup.level && l.level >= move.moveLevel);
    if (higher || higherThere) throw new ApiError(422, 'Only a student of the last class can pass out');
    const { records } = await recordsOf(to.id);
    if (records.length) throw new ApiError(409, `The student already has records in the next session (${records.map((x) => x.label).join(', ')}): change it by hand`);
    await sequelize.transaction(async (transaction) => {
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
    where: { id: classGroupId, campus_id: moving ? [campusId, move.toCampus.id] : campusId, session_id: to.session_id },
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
  return { outcome: 'promoted', className: cls.name, sectionName: section.name, campusName: campusChanges || cls.campus_id !== Number(campusId) ? (move.toCampus?.id === cls.campus_id ? move.toCampus.name : null) : null };
};

module.exports = { preview, promote, moveUp, REASONS };
