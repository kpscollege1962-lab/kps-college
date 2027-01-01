const { Op } = require('sequelize');
const {
  sequelize, SyllabusPlan, SyllabusPlanItem, CourseChapter, CourseMaterialChapter, LectureLog, ClassGroup, Subject, User, AcademicSession,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');
const { scopeOf, canSeePair, assertWrite } = require('./lecture.service');

// Lecture → Syllabus: the yearly plan of a class + subject (which chapters in which months).
//   Teacher of that class + subject (timetable): writes it, saves a draft, submits it.
//   Office (manage CourseMaterial): writes / changes it any time, approves it or sends it back.
//   Viewers (read CourseMaterial): see every plan. Students: the APPROVED plans of their class.
// After approval the teacher cannot change the plan, but still ticks chapters done.
// Progress: a chapter counts as taught when the lecture record has lectures on it (the course
// file's chapter is linked to the same book chapter, or has the same title).

const MAX_ITEMS = 200;
const day = (v) => (v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : null);
const norm = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, ' ').trim();
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : null);

// lectures per book chapter / chapter title for the given class + subject pairs
const lectureIndex = async (campusId, sessionId, classGroupIds, subjectIds) => {
  if (!classGroupIds.length) return new Map();
  const logs = await LectureLog.findAll({
    where: { campus_id: campusId, session_id: sessionId, class_group_id: classGroupIds, subject_id: subjectIds, chapter_id: { [Op.ne]: null } },
    attributes: ['class_group_id', 'subject_id', 'taught_on'],
    include: [{ model: CourseMaterialChapter, as: 'chapter', attributes: ['course_chapter_id', 'title'] }],
  });
  const out = new Map() // `${cg}-${subj}` -> { byBook: Map, byTitle: Map }
  const add = (map, key, on) => {
    if (!key) return;
    const cur = map.get(key) ?? { count: 0, last: null };
    cur.count += 1;
    if (!cur.last || on > cur.last) cur.last = on;
    map.set(key, cur);
  };
  for (const l of logs) {
    const k = `${l.class_group_id}-${l.subject_id}`;
    if (!out.has(k)) out.set(k, { byBook: new Map(), byTitle: new Map() });
    const idx = out.get(k);
    const on = day(l.taught_on);
    add(idx.byBook, l.chapter?.course_chapter_id, on);
    add(idx.byTitle, norm(l.chapter?.title), on);
  }
  return out;
};

const itemDto = (it, idx, today) => {
  const taught = (it.course_chapter_id && idx?.byBook.get(it.course_chapter_id)) || idx?.byTitle.get(norm(it.title)) || null;
  const start = day(it.start_date);
  const end = day(it.end_date);
  const doneOn = day(it.done_on);
  const state = doneOn ? 'done'
    : end && end < today ? 'behind'
      : start && start <= today ? 'current'
        : 'upcoming';
  return {
    id: it.id,
    courseChapterId: it.course_chapter_id,
    bookChapter: it.bookChapter ? { id: it.bookChapter.id, number: it.bookChapter.number, title: it.bookChapter.title } : null,
    title: it.title,
    details: it.details,
    startDate: start,
    endDate: end,
    doneOn,
    state,
    lectures: taught ? { count: taught.count, last: taught.last } : { count: 0, last: null },
  };
};

const summaryOf = (items) => {
  const total = items.length;
  const done = items.filter((i) => i.state === 'done').length;
  return {
    total,
    done,
    behind: items.filter((i) => i.state === 'behind').length,
    current: items.filter((i) => i.state === 'current').length,
    taught: items.filter((i) => i.lectures.count > 0).length,
    percent: total ? Math.round((done / total) * 100) : 0,
  };
};

const planDto = (plan, idx, today, people = new Map()) => {
  const items = [...(plan.items ?? [])].sort((a, b) => a.sort - b.sort || a.id - b.id).map((it) => itemDto(it, idx, today));
  return {
    id: plan.id,
    status: plan.status,
    officeNote: plan.office_note,
    submittedAt: plan.submitted_at,
    submittedBy: people.get(plan.submitted_by) ?? null,
    approvedAt: plan.approved_at,
    approvedBy: people.get(plan.approved_by) ?? null,
    updatedAt: plan.updatedAt,
    items,
    summary: summaryOf(items),
  };
};

const peopleOf = async (plans) => {
  const ids = [...new Set(plans.flatMap((p) => [p.submitted_by, p.approved_by]).filter(Boolean))];
  if (!ids.length) return new Map();
  const users = await User.findAll({ where: { id: ids }, attributes: ['id', 'first_name', 'last_name', 'gender'] });
  return new Map(users.map((u) => [u.id, userName(u)]));
};

const ITEM_INCLUDE = { model: SyllabusPlanItem, as: 'items', include: [{ model: CourseChapter, as: 'bookChapter', attributes: ['id', 'number', 'title'] }] };

// ── Overview: every class + subject the actor may see, with its plan's progress ─────────────
const listPlans = async (campusId, actor, { classGroupId, subjectId, academicLevel } = {}) => {
  const scope = await scopeOf(campusId, actor);
  const classOf = new Map(scope.classes.map((c) => [c.id, c]));
  const pairs = [...scope.pairs.values()].filter((p) => canSeePair(scope, p.classGroupId, p.subjectId)
    && (!classGroupId || p.classGroupId === Number(classGroupId))
    && (!subjectId || p.subjectId === Number(subjectId))
    && (!academicLevel || classOf.get(p.classGroupId)?.academic_level === academicLevel));
  const cgIds = [...new Set(pairs.map((p) => p.classGroupId))];
  const subjIds = [...new Set(pairs.map((p) => p.subjectId))];
  const [plans, subjects, idx] = await Promise.all([
    cgIds.length ? SyllabusPlan.findAll({ where: { campus_id: campusId, session_id: scope.sessionIds, class_group_id: cgIds, subject_id: subjIds }, include: [ITEM_INCLUDE] }) : [],
    subjIds.length ? Subject.findAll({ where: { id: subjIds }, attributes: ['id', 'name'] }) : [],
    lectureIndex(campusId, scope.sessionIds, cgIds, subjIds),
  ]);
  const planOf = new Map(plans.map((p) => [`${p.class_group_id}-${p.subject_id}`, p]));
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const today = localToday();
  const rows = pairs.map((p) => {
    const k = `${p.classGroupId}-${p.subjectId}`;
    const c = classOf.get(p.classGroupId);
    const plan = planOf.get(k);
    const dto = plan ? planDto(plan, idx.get(k), today) : null;
    return {
      key: k,
      classGroupId: p.classGroupId,
      className: c?.name ?? '?',
      level: c?.level ?? null,
      academicLevel: c?.academic_level ?? null,
      subjectId: p.subjectId,
      subjectName: subjectName.get(p.subjectId) ?? '?',
      teachers: p.teachers,
      mine: scope.mine.has(k),
      plan: dto ? { id: dto.id, status: dto.status, officeNote: dto.officeNote, updatedAt: dto.updatedAt, summary: dto.summary } : null,
    };
  }).sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.className.localeCompare(b.className) || a.subjectName.localeCompare(b.subjectName));
  return { sessionId: scope.session.id, canManage: actor.manage, rows };
};

const loadPair = async (campusId, actor, cg, subj) => {
  const scope = await scopeOf(campusId, actor);
  const k = `${cg}-${subj}`;
  const pair = scope.pairs.get(k);
  if (!pair || !canSeePair(scope, cg, subj)) throw new ApiError(404, 'This class does not have this subject in the timetable (or it is not yours)');
  const cls = scope.classes.find((c) => c.id === cg);
  // The plan belongs to the session of its class (two sessions may be active together).
  const sid = scope.sessionOf.get(cg) ?? scope.session.id;
  const session = sid === scope.session.id ? scope.session : await AcademicSession.findByPk(sid);
  return { scope, pair, cls, k, session };
};

// ── One plan (with the book's chapters to choose from) ─────────────────────────
const getPlan = async (campusId, actor, classGroupId, subjectId) => {
  const cg = Number(classGroupId);
  const subj = Number(subjectId);
  const { scope, pair, cls, k, session } = await loadPair(campusId, actor, cg, subj);
  const [plan, subject, bookChapters, idx] = await Promise.all([
    SyllabusPlan.findOne({ where: { campus_id: campusId, session_id: session.id, class_group_id: cg, subject_id: subj }, include: [ITEM_INCLUDE] }),
    Subject.findByPk(subj, { attributes: ['id', 'name'] }),
    CourseChapter.findAll({ where: { subject_id: subj, class_level: cls.level, is_active: true }, attributes: ['id', 'number', 'title'], order: [['number', 'ASC'], ['id', 'ASC']] }),
    lectureIndex(campusId, session.id, [cg], [subj]),
  ]);
  const people = plan ? await peopleOf([plan]) : new Map();
  const canWrite = actor.manage || (actor.teach && scope.mine.has(k));
  return {
    session: { id: session.id, name: session.name, startDate: day(session.start_date), endDate: day(session.end_date) },
    classGroup: { id: cls.id, name: cls.name, level: cls.level, academicLevel: cls.academic_level },
    subject: { id: subject?.id ?? subj, name: subject?.name ?? '?' },
    teachers: pair.teachers,
    plan: plan ? planDto(plan, idx.get(k), localToday(), people) : null,
    bookChapters: bookChapters.map((c) => ({ id: c.id, number: c.number, title: c.title })),
    canEdit: canWrite && (actor.manage || !plan || plan.status !== 'approved'),
    canTick: canWrite,
    canApprove: actor.manage,
  };
};

const cleanItems = (items, bookIds) => {
  if (!Array.isArray(items)) throw new ApiError(422, 'The chapters list is missing');
  if (items.length > MAX_ITEMS) throw new ApiError(422, `At most ${MAX_ITEMS} chapters / topics`);
  return items.map((it, i) => {
    const chapterId = it.courseChapterId ? Number(it.courseChapterId) : null;
    if (chapterId && !bookIds.has(chapterId)) throw new ApiError(422, `Row ${i + 1}: that chapter is not in this subject's book for this class`);
    const title = String(it.title ?? '').trim().slice(0, 200);
    if (!title) throw new ApiError(422, `Row ${i + 1}: write the chapter / topic`);
    const start = it.startDate ? day(it.startDate) : null;
    const end = it.endDate ? day(it.endDate) : null;
    if (start && end && end < start) throw new ApiError(422, `Row ${i + 1}: "to" is before "from"`);
    return {
      id: it.id ? Number(it.id) : null,
      course_chapter_id: chapterId,
      title,
      details: String(it.details ?? '').trim().slice(0, 2000) || null,
      start_date: start,
      end_date: end,
      sort: i,
    };
  });
};

// ── Save (draft / submit; office: also approve) ─────────────────────────────────
const savePlan = async (campusId, actor, classGroupId, subjectId, { items, submit = false, approve = false }) => {
  const cg = Number(classGroupId);
  const subj = Number(subjectId);
  const { scope, cls, session } = await loadPair(campusId, actor, cg, subj);
  assertWrite(scope, actor, cg, subj);
  if (approve && !actor.manage) throw new ApiError(403, 'Only the office can approve a syllabus');
  const book = await CourseChapter.findAll({ where: { subject_id: subj, class_level: cls.level }, attributes: ['id'] });
  const rows = cleanItems(items, new Set(book.map((b) => b.id)));
  if ((submit || approve) && !rows.length) throw new ApiError(422, 'Add at least one chapter before submitting');

  await sequelize.transaction(async (transaction) => {
    let plan = await SyllabusPlan.findOne({
      where: { campus_id: campusId, session_id: session.id, class_group_id: cg, subject_id: subj },
      include: [{ model: SyllabusPlanItem, as: 'items' }],
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (plan && plan.status === 'approved' && !actor.manage) {
      throw new ApiError(409, 'This syllabus is approved. Ask the office to send it back if it must change.');
    }
    const now = new Date();
    const status = approve ? 'approved'
      : submit ? 'submitted'
        : actor.manage && plan ? plan.status
          : 'draft';
    const values = {
      status,
      updated_by: actor.userId,
      ...(submit ? { submitted_by: actor.userId, submitted_at: now, office_note: null } : {}),
      ...(approve ? { approved_by: actor.userId, approved_at: now, office_note: null } : {}),
      ...(status !== 'approved' ? { approved_by: null, approved_at: null } : {}),
    };
    if (!plan) {
      plan = await SyllabusPlan.create({
        campus_id: campusId, session_id: session.id, class_group_id: cg, subject_id: subj, created_by: actor.userId, ...values,
      }, { transaction });
      plan.items = [];
    } else {
      await plan.update(values, { transaction });
    }
    const existing = new Map((plan.items ?? []).map((it) => [it.id, it]));
    const keep = new Set();
    for (const r of rows) {
      const { id, ...data } = r;
      const old = id ? existing.get(id) : null;
      if (old) { keep.add(old.id); await old.update(data, { transaction }); }
      else await SyllabusPlanItem.create({ ...data, plan_id: plan.id }, { transaction });
    }
    const gone = [...existing.keys()].filter((id) => !keep.has(id));
    if (gone.length) await SyllabusPlanItem.destroy({ where: { id: gone, plan_id: plan.id }, transaction });
  });
  return getPlan(campusId, actor, cg, subj);
};

const findPlan = async (campusId, planId) => {
  const plan = await SyllabusPlan.findOne({ where: { id: planId, campus_id: campusId } });
  if (!plan) throw new ApiError(404, 'Syllabus not found');
  return plan;
};

const approvePlan = async (campusId, actor, planId) => {
  const plan = await findPlan(campusId, planId);
  const n = await SyllabusPlanItem.count({ where: { plan_id: plan.id } });
  if (!n) throw new ApiError(422, 'This syllabus has no chapters yet');
  await plan.update({ status: 'approved', approved_by: actor.userId, approved_at: new Date(), office_note: null });
  return getPlan(campusId, actor, plan.class_group_id, plan.subject_id);
};

const sendBack = async (campusId, actor, planId, note) => {
  const plan = await findPlan(campusId, planId);
  await plan.update({ status: 'draft', approved_by: null, approved_at: null, office_note: String(note ?? '').trim().slice(0, 2000) || null });
  return getPlan(campusId, actor, plan.class_group_id, plan.subject_id);
};

// ── Tick a chapter done (or not) — allowed after approval too ──────────────────
const markDone = async (campusId, actor, itemId, { done, date }) => {
  const item = await SyllabusPlanItem.findByPk(itemId, { include: [{ model: SyllabusPlan, as: 'plan' }] });
  if (!item || item.plan?.campus_id !== campusId) throw new ApiError(404, 'Chapter not found');
  const scope = await scopeOf(campusId, actor);
  if (!scope.sessionIds.includes(item.plan.session_id)) throw new ApiError(409, 'This syllabus belongs to an earlier session');
  assertWrite(scope, actor, item.plan.class_group_id, item.plan.subject_id);
  const today = localToday();
  const on = date ? day(date) : today;
  if (done && on > today) throw new ApiError(422, 'The date cannot be in the future');
  await item.update(done ? { done_on: on, done_by: actor.userId } : { done_on: null, done_by: null });
  return getPlan(campusId, actor, item.plan.class_group_id, item.plan.subject_id);
};

// ── Students: the approved plans of their own class ─────────────────────────────
const studentPlans = async (enrollment, sessionId) => {
  const plans = await SyllabusPlan.findAll({
    where: { campus_id: enrollment.campus_id, session_id: sessionId, class_group_id: enrollment.class_group_id, status: 'approved' },
    include: [ITEM_INCLUDE, { model: Subject, as: 'subject', attributes: ['id', 'name'] }],
  });
  const idx = await lectureIndex(enrollment.campus_id, sessionId, [enrollment.class_group_id], plans.map((p) => p.subject_id));
  const cls = await ClassGroup.findByPk(enrollment.class_group_id, { attributes: ['id', 'name'] });
  const today = localToday();
  return {
    classGroup: cls ? { id: cls.id, name: cls.name } : null,
    plans: plans
      .map((p) => ({ subject: { id: p.subject?.id, name: p.subject?.name ?? '?' }, ...planDto(p, idx.get(`${p.class_group_id}-${p.subject_id}`), today) }))
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name)),
  };
};

// ── Print: every plan of one class ──────────────────────────────────────────────
const classPlans = async (campusId, actor, classGroupId) => {
  const cg = Number(classGroupId);
  const list = await listPlans(campusId, actor, { classGroupId: cg });
  const out = [];
  for (const row of list.rows) {
    if (!row.plan) continue;
    // eslint-disable-next-line no-await-in-loop
    const one = await getPlan(campusId, actor, cg, row.subjectId);
    out.push({ subject: one.subject, teachers: one.teachers, plan: one.plan });
  }
  return { rows: out };
};

module.exports = { listPlans, getPlan, savePlan, approvePlan, sendBack, markDone, studentPlans, classPlans };
