const { Op } = require('sequelize');
const {
  sequelize, CourseMaterial, CourseMaterialChapter, CourseChapter, LectureBoard, LectureBoardPage, LectureLog,
  ClassGroup, Section, Subject, Staff, User,
} = require('../../../models');
const { currentSession } = require('../../../utils/currentSession');
const { teachingClasses, sessionsIn } = require('../../../utils/runningClasses');
const ApiError = require('../../../utils/ApiError');
const { saveUpload, headOfFile, removeFile } = require('../../../utils/localFiles');
const { subjectTeachers } = require('../../exams/utils/examRules');
const { localToday: todayLocal } = require('../../rota/utils/localDate');

// Lecture → Course content (PDF per class + subject, split into chapters by page ranges),
// whiteboards and the lecture log.
//
// Who (actor flags from CASL subject CourseMaterial, see actorOf in the controller):
//   manage = the office (Campus Admin, Super Admin): every class + subject, hide, delete, restore,
//            delete permanently, log on behalf of a teacher.
//   read   = view everything (Principal, School Admin, Exam Controller).
//   teach  = a teacher: only the class + subject pairs they teach in the timetable (active session).
// Students read the visible materials of their own class through /me/course-content.

const FOLDER = 'course-content';
const BACKGROUNDS = ['plain', 'lined', 'grid', 'dark'];
const MAX_STROKES_BYTES = 8 * 1024 * 1024;

const day = (v) => (v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : null);
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : null);

const activeSession = async (campusId) => {
  const s = await currentSession(campusId);
  if (!s) throw new ApiError(404, 'No active academic session is configured');
  return s;
};

// ── Scope ────────────────────────────────────────────────────────────────────

// What the actor may see / change at this campus in the active session.
//   pairs:    Map `${cg}-${subj}` -> { classGroupId, subjectId, sectionIds:Set, teachers:[{id,name}] }
//   mine:     Set of `${cg}-${subj}` the actor teaches (teachers)
//   mineSect: Set of `${cg}-${sec}-${subj}` the actor teaches
// Every session taught now: two may be active together after a partial promotion (9th held back
// in 2026, the promoted 8th in 2027's 9th). A class id says its session (`sessionOf`).
const lectureSessionIds = async (campusId) => {
  const session = await activeSession(campusId);
  const live = await teachingClasses(campusId);
  return { session, live, sessionIds: [...new Set([session.id, ...[...live.values()].map((c) => c.sessionId)])] };
};

const scopeOf = async (campusId, actor) => {
  const { session, sessionIds, live } = await lectureSessionIds(campusId);
  const [teacherMaps, classes] = await Promise.all([
    Promise.all(sessionIds.map((id) => subjectTeachers(campusId, id, { withParts: false }))),
    ClassGroup.findAll({ where: { campus_id: campusId, session_id: sessionIds }, attributes: ['id', 'name', 'level', 'academic_level', 'session_id'], order: [['level', 'ASC'], ['name', 'ASC']] }),
  ]);
  // the timetable pairs of classes taught now (an emptied class of the older session drops out;
  // its course files stay listed for the office through `classes`)
  const teachers = new Map(teacherMaps.flatMap((m) => [...m]).filter(([key]) => !live.size || live.has(Number(key.split('-')[0]))));
  const sessionOf = new Map(classes.map((c) => [c.id, c.session_id]));
  const classIds = new Set(classes.map((c) => c.id));
  const pairs = new Map();
  const mine = new Set();
  const mineSect = new Set();
  for (const [key, staff] of teachers) {
    const [cg, sec, subj] = key.split('-').map(Number);
    if (!classIds.has(cg)) continue;
    const k = `${cg}-${subj}`;
    if (!pairs.has(k)) pairs.set(k, { classGroupId: cg, subjectId: subj, sectionIds: new Set(), teachers: [] });
    const p = pairs.get(k);
    p.sectionIds.add(sec);
    for (const s of staff) if (!p.teachers.some((t) => t.id === s.id)) p.teachers.push(s);
    if (actor.staffId && staff.some((s) => s.id === actor.staffId)) { mine.add(k); mineSect.add(key); }
  }
  // two sessions running: class names carry their session ("9th · 2027")
  const classLabel = (c) => (sessionsIn(live) > 1 && live.get(c.id) ? `${c.name} · ${live.get(c.id).sessionName}` : c.name);
  return { session, sessionIds, sessionOf, classes, classLabel, pairs, mine, mineSect, all: actor.manage || actor.read };
};

const canSeePair = (scope, cg, subj) => scope.all || scope.mine.has(`${cg}-${subj}`);

const assertWrite = (scope, actor, cg, subj) => {
  if (actor.manage) return;
  if (actor.teach && scope.mine.has(`${cg}-${subj}`)) return;
  throw new ApiError(403, 'Only a teacher of this subject in this class (or the office) can do this');
};

// ── Options (pickers) ────────────────────────────────────────────────────────

const options = async (campusId, actor) => {
  const scope = await scopeOf(campusId, actor);
  const subjectIds = [...new Set([...scope.pairs.values()].map((p) => p.subjectId))];
  const sectionIds = [...new Set([...scope.pairs.values()].flatMap((p) => [...p.sectionIds]))];
  const [subjects, sections] = await Promise.all([
    Subject.findAll({ where: { id: subjectIds }, attributes: ['id', 'name'], order: [['name', 'ASC']] }),
    Section.findAll({ where: { id: sectionIds }, attributes: ['id', 'name', 'class_group_id'], order: [['name', 'ASC']] }),
  ]);
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const sectionName = new Map(sections.map((s) => [s.id, s.name]));
  const visible = [...scope.pairs.entries()].filter(([k]) => scope.all || scope.mine.has(k));
  const classOf = new Map(scope.classes.map((c) => [c.id, c]));
  const classes = scope.classes
    .filter((c) => visible.some(([, p]) => p.classGroupId === c.id))
    .map((c) => ({
      id: c.id,
      name: scope.classLabel(c),
      level: c.level,
      academicLevel: c.academic_level,
      subjects: visible
        .filter(([, p]) => p.classGroupId === c.id)
        .map(([k, p]) => ({
          id: p.subjectId,
          name: subjectName.get(p.subjectId) ?? '?',
          teachers: p.teachers,
          mine: scope.mine.has(k),
          // the sections the actor may log a lecture for (teacher: own ones; office: all)
          sections: [...p.sectionIds]
            .filter((sec) => actor.manage || scope.mineSect.has(`${c.id}-${sec}-${p.subjectId}`))
            .map((sec) => ({ id: sec, name: sectionName.get(sec) ?? '?' }))
            .sort((a, b) => a.name.localeCompare(b.name)),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }));
  const teacherMap = new Map();
  for (const [, p] of visible) for (const t of p.teachers) teacherMap.set(t.id, t);
  return {
    sessionId: scope.session.id,
    canManage: actor.manage,
    canTeach: actor.teach || actor.manage,
    canReadAll: scope.all,
    staffId: actor.staffId,
    classes,
    teachers: [...teacherMap.values()].sort((a, b) => String(a.name).localeCompare(String(b.name))),
    levelOf: Object.fromEntries([...classOf.values()].map((c) => [c.id, c.level])),
  };
};

// ── Course materials ─────────────────────────────────────────────────────────

const MATERIAL_INCLUDE = [
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level', 'academic_level'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name'] },
  { model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] },
  { model: User, as: 'uploader', attributes: ['id', 'first_name', 'last_name', 'gender'] },
];

const chapterDto = (c) => ({
  id: c.id, number: c.number, title: c.title, startPage: c.start_page, endPage: c.end_page,
  courseChapterId: c.course_chapter_id,
});

const materialDto = (m, actor, extra = {}) => ({
  id: m.id,
  title: m.title,
  description: m.description,
  classGroup: m.classGroup ? { id: m.classGroup.id, name: m.classGroup.name, level: m.classGroup.level, academicLevel: m.classGroup.academic_level } : { id: m.class_group_id },
  subject: m.subject ? { id: m.subject.id, name: m.subject.name } : { id: m.subject_id },
  teacher: m.staff ? { id: m.staff.id, name: m.staff.full_name } : null,
  uploadedBy: userName(m.uploader),
  file: { url: m.file_url, name: m.file_name, size: m.file_size },
  pageCount: m.page_count,
  visibleToStudents: !!m.visible_to_students,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
  deletedAt: m.deletedAt ?? null,
  chapters: m.chapters ? [...m.chapters].sort((a, b) => a.start_page - b.start_page || a.number - b.number).map(chapterDto) : undefined,
  canEdit: !!actor && (actor.manage || (actor.teach && actor.staffId && m.staff_id === actor.staffId)),
  ...extra,
});

const findMaterial = async (campusId, id, options = {}) => {
  const m = await CourseMaterial.findOne({ where: { id, campus_id: campusId }, include: MATERIAL_INCLUDE, ...options });
  if (!m) throw new ApiError(404, 'Course content not found');
  return m;
};

// May the actor change this material? Office: always. Teacher: their own upload of a class +
// subject they still teach.
const assertOwner = (scope, actor, m) => {
  if (actor.manage) return;
  if (actor.teach && actor.staffId && m.staff_id === actor.staffId && scope.mine.has(`${m.class_group_id}-${m.subject_id}`)) return;
  throw new ApiError(403, 'Only the teacher who uploaded this (or the office) can change it');
};

const listMaterials = async (campusId, actor, { classGroupId, subjectId, staffId, q, academicLevel } = {}) => {
  const scope = await scopeOf(campusId, actor);
  const where = { campus_id: campusId, session_id: scope.sessionIds };
  if (classGroupId) where.class_group_id = classGroupId;
  if (subjectId) where.subject_id = subjectId;
  if (staffId === 0) where.staff_id = null;
  else if (staffId) where.staff_id = staffId;
  if (q) where[Op.or] = [{ title: { [Op.like]: `%${q}%` } }, { file_name: { [Op.like]: `%${q}%` } }];
  const include = MATERIAL_INCLUDE.map((i) => (i.as === 'classGroup' && academicLevel ? { ...i, where: { academic_level: academicLevel }, required: true } : i));
  const rows = await CourseMaterial.findAll({
    where,
    include: [...include, { model: CourseMaterialChapter, as: 'chapters', attributes: ['id', 'number', 'title', 'start_page', 'end_page', 'course_chapter_id'] }],
    order: [['createdAt', 'DESC']],
  });
  const visible = rows.filter((m) => canSeePair(scope, m.class_group_id, m.subject_id));
  const lectures = visible.length ? await LectureLog.findAll({
    where: { material_id: visible.map((m) => m.id) },
    attributes: ['material_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n'], [sequelize.fn('MAX', sequelize.col('taught_on')), 'last']],
    group: ['material_id'],
    raw: true,
  }) : [];
  const lecOf = new Map(lectures.map((l) => [l.material_id, { count: Number(l.n), last: day(l.last) }]));
  return {
    materials: visible.map((m) => materialDto(m, actor, { lectures: lecOf.get(m.id) ?? { count: 0, last: null } })),
  };
};

const getMaterial = async (campusId, actor, id) => {
  const scope = await scopeOf(campusId, actor);
  const m = await findMaterial(campusId, id, { include: [...MATERIAL_INCLUDE, { model: CourseMaterialChapter, as: 'chapters' }] });
  if (!canSeePair(scope, m.class_group_id, m.subject_id)) throw new ApiError(403, 'You do not teach this class and subject');
  // the book chapters (course articulation) of this subject + class level, to link a PDF chapter to
  const bookChapters = await CourseChapter.findAll({
    where: { subject_id: m.subject_id, class_level: m.classGroup?.level ?? -1, is_active: true },
    attributes: ['id', 'number', 'title'],
    order: [['number', 'ASC']],
  });
  return {
    material: materialDto(m, actor),
    bookChapters: bookChapters.map((c) => ({ id: c.id, number: c.number, title: c.title })),
  };
};

const cleanChapters = (chapters, pageCount) => {
  if (!Array.isArray(chapters)) return [];
  const out = chapters.map((c) => ({
    title: String(c.title ?? '').trim().slice(0, 200),
    start: Number(c.startPage),
    end: Number(c.endPage),
    courseChapterId: c.courseChapterId ? Number(c.courseChapterId) : null,
  }));
  for (const [i, c] of out.entries()) {
    const label = `Chapter ${i + 1}`;
    if (!c.title) throw new ApiError(422, `${label}: enter a title`);
    if (!Number.isInteger(c.start) || !Number.isInteger(c.end) || c.start < 1 || c.end < 1) throw new ApiError(422, `${label} (${c.title}): pages must be whole numbers from 1`);
    if (c.end < c.start) throw new ApiError(422, `${label} (${c.title}): the last page is before the first page`);
    if (pageCount && c.end > pageCount) throw new ApiError(422, `${label} (${c.title}): the file has only ${pageCount} page(s)`);
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
};

const saveChapterRows = async (material, chapters, transaction) => {
  const valid = chapters.filter((c) => c.courseChapterId);
  if (valid.length) {
    const ok = await CourseChapter.findAll({
      where: { id: valid.map((c) => c.courseChapterId), subject_id: material.subject_id },
      attributes: ['id'],
      transaction,
    });
    const okIds = new Set(ok.map((c) => c.id));
    for (const c of chapters) if (c.courseChapterId && !okIds.has(c.courseChapterId)) c.courseChapterId = null;
  }
  await CourseMaterialChapter.destroy({ where: { material_id: material.id }, transaction });
  if (chapters.length) {
    await CourseMaterialChapter.bulkCreate(chapters.map((c, i) => ({
      material_id: material.id, number: i + 1, title: c.title, start_page: c.start, end_page: c.end, course_chapter_id: c.courseChapterId,
    })), { transaction });
  }
};

const parseJson = (v, fallback) => {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { throw new ApiError(422, 'Chapters are not in the right format'); }
};

// the upload (memory buffer or temp file on disk) really is a PDF: its first bytes
const isPdf = (file) => Boolean(file) && headOfFile(file, 5).toString('ascii') === '%PDF-';
const sizeOf = (file) => file.size ?? file.buffer?.length ?? null;

const createMaterial = async (campusId, actor, body, file) => {
  if (!file) throw new ApiError(422, 'Choose the PDF file');
  if (!isPdf(file)) throw new ApiError(422, 'Only PDF files can be uploaded as course content');
  const classGroupId = Number(body.classGroupId);
  const subjectId = Number(body.subjectId);
  const scope = await scopeOf(campusId, actor);
  if (!scope.pairs.has(`${classGroupId}-${subjectId}`)) throw new ApiError(422, 'This subject is not taught in this class (timetable)');
  assertWrite(scope, actor, classGroupId, subjectId);
  // whose content: a teacher's own; the office may give it to a teacher of that class + subject
  let staffId = actor.manage ? null : actor.staffId;
  if (actor.manage && body.staffId) {
    const sid = Number(body.staffId);
    if (!scope.pairs.get(`${classGroupId}-${subjectId}`).teachers.some((t) => t.id === sid)) throw new ApiError(422, 'This teacher does not teach this subject in this class');
    staffId = sid;
  } else if (actor.manage && actor.teach && scope.mine.has(`${classGroupId}-${subjectId}`)) {
    staffId = actor.staffId;
  }
  const pageCount = Number(body.pageCount) > 0 ? Math.min(Number(body.pageCount), 65535) : null;
  const chapters = cleanChapters(parseJson(body.chapters, []), pageCount);
  const title = String(body.title ?? '').trim() || String(file.originalname ?? 'Course content').replace(/\.pdf$/i, '');
  const saved = saveUpload(file, FOLDER, { originalName: file.originalname });
  try {
    return await sequelize.transaction(async (transaction) => {
      const m = await CourseMaterial.create({
        campus_id: campusId,
        session_id: scope.sessionOf.get(classGroupId) ?? scope.session.id,
        class_group_id: classGroupId,
        subject_id: subjectId,
        staff_id: staffId,
        uploaded_by: actor.userId,
        title: title.slice(0, 200),
        description: String(body.description ?? '').trim() || null,
        file_url: saved.url,
        file_public_id: saved.public_id,
        file_name: String(file.originalname ?? '').slice(0, 255) || null,
        file_size: sizeOf(file),
        page_count: pageCount,
        visible_to_students: !['false', '0', false, 0].includes(body.visibleToStudents),
      }, { transaction });
      await saveChapterRows(m, chapters, transaction);
      return { id: m.id };
    });
  } catch (err) {
    removeFile(saved.public_id);
    throw err;
  }
};

const updateMaterial = async (campusId, actor, id, body, file) => {
  const scope = await scopeOf(campusId, actor);
  const m = await findMaterial(campusId, id);
  assertOwner(scope, actor, m);
  const patch = {};
  if (body.title !== undefined) {
    const t = String(body.title).trim();
    if (!t) throw new ApiError(422, 'Enter a title');
    patch.title = t.slice(0, 200);
  }
  if (body.description !== undefined) patch.description = String(body.description ?? '').trim() || null;
  if (body.visibleToStudents !== undefined) patch.visible_to_students = !['false', '0', false, 0].includes(body.visibleToStudents);
  if (body.pageCount !== undefined && Number(body.pageCount) > 0) patch.page_count = Math.min(Number(body.pageCount), 65535);
  if (actor.manage && body.staffId !== undefined) {
    const sid = body.staffId ? Number(body.staffId) : null;
    if (sid && !scope.pairs.get(`${m.class_group_id}-${m.subject_id}`)?.teachers.some((t) => t.id === sid)) throw new ApiError(422, 'This teacher does not teach this subject in this class');
    patch.staff_id = sid;
  }
  let saved = null;
  if (file) {
    if (!isPdf(file)) throw new ApiError(422, 'Only PDF files can be uploaded as course content');
    saved = saveUpload(file, FOLDER, { originalName: file.originalname });
    Object.assign(patch, {
      file_url: saved.url, file_public_id: saved.public_id,
      file_name: String(file.originalname ?? '').slice(0, 255) || null, file_size: sizeOf(file),
    });
    if (!(Number(body.pageCount) > 0)) patch.page_count = null;
  }
  const oldFile = m.file_public_id;
  try {
    await sequelize.transaction(async (transaction) => {
      await m.update(patch, { transaction });
      // a new file: chapters beyond its last page no longer fit, keep the others
      if (file && patch.page_count) {
        await CourseMaterialChapter.destroy({ where: { material_id: m.id, end_page: { [Op.gt]: patch.page_count } }, transaction });
      }
      // writing on the old file's pages does not belong to the new file
      if (file) {
        const boards = await LectureBoard.findAll({ where: { material_id: m.id }, attributes: ['id'], transaction });
        if (boards.length) await LectureBoardPage.destroy({ where: { board_id: boards.map((b) => b.id) }, transaction });
      }
    });
  } catch (err) {
    if (saved) removeFile(saved.public_id);
    throw err;
  }
  if (saved && oldFile) removeFile(oldFile);
  return getMaterial(campusId, actor, id);
};

const saveChapters = async (campusId, actor, id, { chapters }) => {
  const scope = await scopeOf(campusId, actor);
  const m = await findMaterial(campusId, id);
  assertOwner(scope, actor, m);
  const clean = cleanChapters(chapters, m.page_count);
  await sequelize.transaction((transaction) => saveChapterRows(m, clean, transaction));
  return getMaterial(campusId, actor, id);
};

const deleteMaterial = async (campusId, actor, id) => {
  const scope = await scopeOf(campusId, actor);
  const m = await findMaterial(campusId, id);
  assertOwner(scope, actor, m);
  await sequelize.transaction(async (transaction) => {
    await m.update({ deleted_by: actor.userId }, { transaction });
    await m.destroy({ transaction });
  });
  return { id };
};

const listDeleted = async (campusId, actor) => {
  const { sessionIds } = await lectureSessionIds(campusId);
  const rows = await CourseMaterial.findAll({
    where: { campus_id: campusId, session_id: sessionIds, deletedAt: { [Op.ne]: null } },
    include: MATERIAL_INCLUDE,
    paranoid: false,
    order: [['deletedAt', 'DESC']],
  });
  const deleters = await User.findAll({ where: { id: [...new Set(rows.map((r) => r.deleted_by).filter(Boolean))] }, attributes: ['id', 'first_name', 'last_name', 'gender'] });
  const nameOf = new Map(deleters.map((u) => [u.id, userName(u)]));
  return { materials: rows.map((m) => materialDto(m, actor, { deletedBy: nameOf.get(m.deleted_by) ?? null })) };
};

const restoreMaterial = async (campusId, _actor, id) => {
  const m = await CourseMaterial.findOne({ where: { id, campus_id: campusId }, paranoid: false });
  if (!m || !m.deletedAt) throw new ApiError(404, 'Deleted course content not found');
  await sequelize.transaction(async (transaction) => {
    await m.restore({ transaction });
    await m.update({ deleted_by: null }, { transaction });
  });
  return { id };
};

const purgeMaterial = async (campusId, _actor, id) => {
  const m = await CourseMaterial.findOne({ where: { id, campus_id: campusId }, paranoid: false });
  if (!m || !m.deletedAt) throw new ApiError(404, 'Only content in "Recently deleted" can be deleted permanently');
  const fileId = m.file_public_id;
  await m.destroy({ force: true });
  removeFile(fileId);
  return { id };
};

// ── Coverage (office overview: class / subject / teacher) ────────────────────

const coverage = async (campusId, actor) => {
  const scope = await scopeOf(campusId, actor);
  const [materials, logs, subjects] = await Promise.all([
    CourseMaterial.findAll({
      where: { campus_id: campusId, session_id: scope.sessionIds },
      attributes: ['id', 'class_group_id', 'subject_id', 'staff_id', 'page_count', 'createdAt'],
      include: [{ model: CourseMaterialChapter, as: 'chapters', attributes: ['id'] }],
    }),
    LectureLog.findAll({
      where: { campus_id: campusId, session_id: scope.sessionIds },
      attributes: ['class_group_id', 'subject_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n'], [sequelize.fn('MAX', sequelize.col('taught_on')), 'last']],
      group: ['class_group_id', 'subject_id'],
      raw: true,
    }),
    Subject.findAll({ attributes: ['id', 'name'] }),
  ]);
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));
  const logOf = new Map(logs.map((l) => [`${l.class_group_id}-${l.subject_id}`, { count: Number(l.n), last: day(l.last) }]));
  const rows = [];
  for (const [k, p] of scope.pairs) {
    if (!canSeePair(scope, p.classGroupId, p.subjectId)) continue;
    const mats = materials.filter((m) => m.class_group_id === p.classGroupId && m.subject_id === p.subjectId);
    const cls = scope.classes.find((c) => c.id === p.classGroupId);
    rows.push({
      classGroup: { id: cls.id, name: cls.name, level: cls.level, academicLevel: cls.academic_level },
      subject: { id: p.subjectId, name: subjectName.get(p.subjectId) ?? '?' },
      teachers: p.teachers.map((t) => ({
        ...t,
        uploads: mats.filter((m) => m.staff_id === t.id).length,
      })),
      materials: mats.length,
      chapters: mats.reduce((s, m) => s + (m.chapters?.length ?? 0), 0),
      pages: mats.reduce((s, m) => s + (m.page_count ?? 0), 0),
      lastUpload: mats.length ? mats.map((m) => m.createdAt).sort().pop() : null,
      lectures: logOf.get(k) ?? { count: 0, last: null },
    });
  }
  rows.sort((a, b) => a.classGroup.level - b.classGroup.level || a.classGroup.name.localeCompare(b.classGroup.name) || a.subject.name.localeCompare(b.subject.name));
  return { rows };
};

// ── Whiteboards ──────────────────────────────────────────────────────────────

const boardDto = (b, pages) => ({
  id: b.id,
  title: b.title,
  background: b.background,
  pageCount: b.page_count,
  material: b.material ? {
    id: b.material.id, title: b.material.title, fileUrl: b.material.file_url, pageCount: b.material.page_count,
    chapters: b.material.chapters ? [...b.material.chapters].sort((x, y) => x.start_page - y.start_page).map(chapterDto) : [],
  } : null,
  classGroup: b.classGroup ? { id: b.classGroup.id, name: b.classGroup.name } : null,
  subject: b.subject ? { id: b.subject.id, name: b.subject.name } : null,
  updatedAt: b.updatedAt,
  ...(pages ? { pages } : {}),
});

const findBoard = async (campusId, actor, id) => {
  const b = await LectureBoard.findOne({
    where: { id, campus_id: campusId, user_id: actor.userId },
    include: [
      { model: CourseMaterial, as: 'material', include: [{ model: CourseMaterialChapter, as: 'chapters' }] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
    ],
  });
  if (!b) throw new ApiError(404, 'Whiteboard not found');
  return b;
};

const listBoards = async (campusId, actor) => {
  const rows = await LectureBoard.findAll({
    where: { campus_id: campusId, user_id: actor.userId },
    include: [
      { model: CourseMaterial, as: 'material', attributes: ['id', 'title', 'file_url', 'page_count'] },
      { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
      { model: Subject, as: 'subject', attributes: ['id', 'name'] },
    ],
    order: [['updatedAt', 'DESC']],
    limit: 200,
  });
  // a board on a deleted course file is hidden (the include returns no material)
  return { boards: rows.filter((b) => !b.material_id || b.material).map((b) => boardDto(b)) };
};

// Open the board for a course file (one per teacher + file, made on first use) or start a blank one.
const openBoard = async (campusId, actor, { materialId, title, background, classGroupId, subjectId }) => {
  if (materialId) {
    const scope = await scopeOf(campusId, actor);
    const m = await findMaterial(campusId, materialId);
    if (!canSeePair(scope, m.class_group_id, m.subject_id)) throw new ApiError(403, 'You do not teach this class and subject');
    const [b] = await LectureBoard.findOrCreate({
      where: { campus_id: campusId, user_id: actor.userId, material_id: m.id },
      defaults: {
        title: m.title, background: 'plain', page_count: m.page_count || 1,
        class_group_id: m.class_group_id, subject_id: m.subject_id,
      },
    });
    return { id: b.id };
  }
  let cg = classGroupId ? Number(classGroupId) : null;
  let subj = subjectId ? Number(subjectId) : null;
  if (cg && subj) {
    const scope = await scopeOf(campusId, actor);
    if (!canSeePair(scope, cg, subj)) { cg = null; subj = null; }
  } else { cg = null; subj = null; }
  const b = await LectureBoard.create({
    campus_id: campusId, user_id: actor.userId, material_id: null,
    class_group_id: cg, subject_id: subj,
    title: String(title ?? '').trim().slice(0, 200) || `Whiteboard ${todayLocal()}`,
    background: BACKGROUNDS.includes(background) ? background : 'plain',
    page_count: 1,
  });
  return { id: b.id };
};

const getBoard = async (campusId, actor, id) => {
  const b = await findBoard(campusId, actor, id);
  if (b.material_id && !b.material) throw new ApiError(404, 'This course file was deleted');
  const pages = await LectureBoardPage.findAll({ where: { board_id: b.id }, attributes: ['page_no', 'strokes'] });
  const out = {};
  for (const p of pages) {
    try { out[p.page_no] = JSON.parse(p.strokes); } catch { out[p.page_no] = []; }
  }
  return { board: boardDto(b, out) };
};

const updateBoard = async (campusId, actor, id, { title, background, pageCount }) => {
  const b = await findBoard(campusId, actor, id);
  const patch = {};
  if (title !== undefined && String(title).trim()) patch.title = String(title).trim().slice(0, 200);
  if (background !== undefined && BACKGROUNDS.includes(background)) patch.background = background;
  // pages of a blank board grow as the teacher adds them; a course file's count follows the file
  if (pageCount !== undefined && !b.material_id) patch.page_count = Math.max(1, Math.min(Number(pageCount) || 1, 500));
  if (pageCount !== undefined && b.material_id && Number(pageCount) > 0) patch.page_count = Math.min(Number(pageCount), 65535);
  await b.update(patch);
  return { board: boardDto(b) };
};

const savePage = async (campusId, actor, id, pageNo, { strokes }) => {
  const b = await findBoard(campusId, actor, id);
  if (!Array.isArray(strokes)) throw new ApiError(422, 'Nothing to save');
  const text = JSON.stringify(strokes);
  if (text.length > MAX_STROKES_BYTES) throw new ApiError(413, 'This page has too much writing to save: clear some of it or use a new page');
  const max = b.material_id ? (b.material?.page_count || b.page_count || 65535) : Math.min(b.page_count + 1, 500);
  if (pageNo < 1 || pageNo > max) throw new ApiError(422, 'This page does not exist');
  await sequelize.transaction(async (transaction) => {
    if (!strokes.length) {
      await LectureBoardPage.destroy({ where: { board_id: b.id, page_no: pageNo }, transaction });
    } else {
      const existing = await LectureBoardPage.findOne({ where: { board_id: b.id, page_no: pageNo }, transaction });
      if (existing) await existing.update({ strokes: text }, { transaction });
      else await LectureBoardPage.create({ board_id: b.id, page_no: pageNo, strokes: text }, { transaction });
    }
    if (!b.material_id && pageNo > b.page_count) await b.update({ page_count: pageNo }, { transaction });
    else {
      b.changed('updatedAt', true); // "last used" order of the board list
      await b.save({ transaction });
    }
  });
  return { pageNo, saved: strokes.length };
};

// Remove a page of a blank board: later pages move up one.
const deletePage = async (campusId, actor, id, pageNo) => {
  const b = await findBoard(campusId, actor, id);
  if (b.material_id) throw new ApiError(422, 'Pages of a course file cannot be removed (clear the writing instead)');
  if (b.page_count <= 1) throw new ApiError(422, 'A whiteboard keeps at least one page');
  if (pageNo < 1 || pageNo > b.page_count) throw new ApiError(422, 'This page does not exist');
  await sequelize.transaction(async (transaction) => {
    await LectureBoardPage.destroy({ where: { board_id: b.id, page_no: pageNo }, transaction });
    const later = await LectureBoardPage.findAll({ where: { board_id: b.id, page_no: { [Op.gt]: pageNo } }, order: [['page_no', 'ASC']], transaction });
    for (const p of later) await p.update({ page_no: p.page_no - 1 }, { transaction });
    await b.update({ page_count: b.page_count - 1 }, { transaction });
  });
  return { pageCount: b.page_count };
};

const deleteBoard = async (campusId, actor, id) => {
  const b = await findBoard(campusId, actor, id);
  await b.destroy(); // pages cascade
  return { id };
};

// ── Lecture log ──────────────────────────────────────────────────────────────

const LOG_INCLUDE = [
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
  { model: Section, as: 'section', attributes: ['id', 'name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name'] },
  { model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender'] },
  { model: CourseMaterial, as: 'material', attributes: ['id', 'title'], paranoid: false },
  { model: CourseMaterialChapter, as: 'chapter', attributes: ['id', 'number', 'title', 'start_page', 'end_page'] },
];

const logDto = (l, actor) => ({
  id: l.id,
  taughtOn: day(l.taught_on),
  classGroup: l.classGroup ? { id: l.classGroup.id, name: l.classGroup.name } : { id: l.class_group_id },
  section: l.section ? { id: l.section.id, name: l.section.name } : null,
  subject: l.subject ? { id: l.subject.id, name: l.subject.name } : { id: l.subject_id },
  teacher: l.staff ? { id: l.staff.id, name: l.staff.full_name } : null,
  material: l.material ? { id: l.material.id, title: l.material.title } : null,
  chapter: l.chapter ? chapterDto(l.chapter) : null,
  pages: l.pages,
  topic: l.topic,
  notes: l.notes,
  canEdit: actor.manage || (!!actor.staffId && l.staff_id === actor.staffId),
});

const listLogs = async (campusId, actor, { from, to, classGroupId, sectionId, subjectId, staffId, materialId, limit = 300 }) => {
  const scope = await scopeOf(campusId, actor);
  const where = { campus_id: campusId, session_id: scope.sessionIds };
  if (from || to) where.taught_on = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
  if (classGroupId) where.class_group_id = classGroupId;
  if (sectionId) where.section_id = sectionId;
  if (subjectId) where.subject_id = subjectId;
  if (materialId) where.material_id = materialId;
  if (!scope.all) where.staff_id = actor.staffId ?? -1; // a teacher sees their own log
  else if (staffId) where.staff_id = staffId;
  const rows = await LectureLog.findAll({ where, include: LOG_INCLUDE, order: [['taught_on', 'DESC'], ['id', 'DESC']], limit });
  return { logs: rows.map((l) => logDto(l, actor)) };
};

const checkLogBody = async (campusId, actor, scope, body, current = null) => {
  const cg = Number(body.classGroupId ?? current?.class_group_id);
  const subj = Number(body.subjectId ?? current?.subject_id);
  const sec = body.sectionId !== undefined ? (body.sectionId ? Number(body.sectionId) : null) : (current?.section_id ?? null);
  const pair = scope.pairs.get(`${cg}-${subj}`);
  if (!pair) throw new ApiError(422, 'This subject is not taught in this class (timetable)');
  if (sec && !pair.sectionIds.has(sec)) throw new ApiError(422, 'This subject is not taught in this section');
  let staffId = current?.staff_id ?? actor.staffId;
  if (actor.manage) {
    if (body.staffId !== undefined) staffId = body.staffId ? Number(body.staffId) : null;
    if (staffId && !pair.teachers.some((t) => t.id === staffId) && staffId !== actor.staffId) throw new ApiError(422, 'This teacher does not teach this subject in this class');
  } else {
    if (!actor.staffId) throw new ApiError(403, 'No staff record is linked to this account');
    const ok = sec ? scope.mineSect.has(`${cg}-${sec}-${subj}`) : scope.mine.has(`${cg}-${subj}`);
    if (!ok) throw new ApiError(403, 'You do not teach this subject in this class');
    staffId = actor.staffId;
  }
  const taughtOn = body.taughtOn ?? day(current?.taught_on);
  if (!taughtOn) throw new ApiError(422, 'Choose the date');
  if (taughtOn > todayLocal()) throw new ApiError(422, 'A lecture cannot be recorded for a future date');
  let materialId = body.materialId !== undefined ? (body.materialId ? Number(body.materialId) : null) : (current?.material_id ?? null);
  let chapterId = body.chapterId !== undefined ? (body.chapterId ? Number(body.chapterId) : null) : (current?.chapter_id ?? null);
  if (materialId) {
    const m = await CourseMaterial.findOne({ where: { id: materialId, campus_id: campusId }, attributes: ['id', 'class_group_id', 'subject_id'] });
    if (!m || m.class_group_id !== cg || m.subject_id !== subj) throw new ApiError(422, 'This course file is not for this class and subject');
  } else chapterId = null;
  if (chapterId) {
    const c = await CourseMaterialChapter.findOne({ where: { id: chapterId, material_id: materialId }, attributes: ['id'] });
    if (!c) chapterId = null;
  }
  if (!materialId && !String(body.topic ?? current?.topic ?? '').trim()) throw new ApiError(422, 'Choose the course file / chapter or write the topic taught');
  return {
    class_group_id: cg, section_id: sec, subject_id: subj, staff_id: staffId, taught_on: taughtOn,
    material_id: materialId, chapter_id: chapterId,
    pages: body.pages !== undefined ? (String(body.pages ?? '').trim().slice(0, 60) || null) : (current?.pages ?? null),
    topic: body.topic !== undefined ? (String(body.topic ?? '').trim().slice(0, 255) || null) : (current?.topic ?? null),
    notes: body.notes !== undefined ? (String(body.notes ?? '').trim() || null) : (current?.notes ?? null),
  };
};

const createLog = async (campusId, actor, body) => {
  const scope = await scopeOf(campusId, actor);
  const data = await checkLogBody(campusId, actor, scope, body);
  const l = await LectureLog.create({ ...data, campus_id: campusId, session_id: scope.sessionOf.get(data.class_group_id) ?? scope.session.id, user_id: actor.userId });
  const full = await LectureLog.findByPk(l.id, { include: LOG_INCLUDE });
  return { log: logDto(full, actor) };
};

const findLog = async (campusId, actor, id) => {
  const l = await LectureLog.findOne({ where: { id, campus_id: campusId } });
  if (!l) throw new ApiError(404, 'Lecture record not found');
  if (!actor.manage && (!actor.staffId || l.staff_id !== actor.staffId)) throw new ApiError(403, 'Only the teacher who recorded this lecture (or the office) can change it');
  return l;
};

const updateLog = async (campusId, actor, id, body) => {
  const l = await findLog(campusId, actor, id);
  const scope = await scopeOf(campusId, actor);
  const data = await checkLogBody(campusId, actor, scope, body, l);
  await l.update(data);
  const full = await LectureLog.findByPk(l.id, { include: LOG_INCLUDE });
  return { log: logDto(full, actor) };
};

const deleteLog = async (campusId, actor, id) => {
  const l = await findLog(campusId, actor, id);
  await l.destroy();
  return { id };
};

// ── Students (/me/course-content) ────────────────────────────────────────────

const studentMaterials = async (enrollment, sessionId, { subjectId } = {}) => {
  const where = {
    campus_id: enrollment.campus_id, session_id: sessionId, class_group_id: enrollment.class_group_id, visible_to_students: true,
  };
  if (subjectId) where.subject_id = subjectId;
  const rows = await CourseMaterial.findAll({
    where,
    include: [...MATERIAL_INCLUDE.filter((i) => i.as !== 'uploader'), { model: CourseMaterialChapter, as: 'chapters' }],
    order: [['createdAt', 'DESC']],
  });
  return { materials: rows.map((m) => materialDto(m, null)) };
};

const studentMaterial = async (enrollment, sessionId, id) => {
  const m = await CourseMaterial.findOne({
    where: {
      id, campus_id: enrollment.campus_id, session_id: sessionId, class_group_id: enrollment.class_group_id, visible_to_students: true,
    },
    include: [...MATERIAL_INCLUDE.filter((i) => i.as !== 'uploader'), { model: CourseMaterialChapter, as: 'chapters' }],
  });
  if (!m) throw new ApiError(404, 'Course content not found');
  return { material: materialDto(m, null) };
};

module.exports = {
  options, listMaterials, getMaterial, createMaterial, updateMaterial, saveChapters, deleteMaterial,
  listDeleted, restoreMaterial, purgeMaterial, coverage,
  listBoards, openBoard, getBoard, updateBoard, savePage, deletePage, deleteBoard,
  listLogs, createLog, updateLog, deleteLog,
  studentMaterials, studentMaterial,
  // shared with syllabus.service
  scopeOf, canSeePair, assertWrite,
};
