const { Op } = require('sequelize');
const { PortalNotice, Campus, ClassGroup, User, UserGlobalRole, UserRoleCampus, Role } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');
const { getMyActiveEnrollment } = require('../../me/services/myFees.service');

// Portal notices / alerts. The office writes them per campus (or for every campus: Super Admin /
// School Admin only); people read the ones meant for them on their Notices page and on Home.

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username : null);

const stateOf = (n, today = localToday()) => {
  if (!n.is_published) return 'hidden';
  if (n.starts_on > today) return 'scheduled';
  if (n.ends_on && n.ends_on < today) return 'ended';
  return 'live';
};

const noticeDto = (n) => ({
  id: n.id,
  title: n.title,
  body: n.body,
  audience: n.audience,
  campusId: n.campus_id,
  campusName: n.campus?.name ?? (n.campus_id ? null : 'All campuses'),
  classGroupId: n.class_group_id,
  className: n.classGroup?.name ?? null,
  startsOn: n.starts_on,
  endsOn: n.ends_on,
  important: Boolean(n.is_important),
  published: Boolean(n.is_published),
  state: stateOf(n),
  createdBy: userName(n.creator),
  createdById: n.created_by ?? null,
  createdAt: n.createdAt,
});

const INCLUDE = [
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
  { model: User, as: 'creator', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

// ── Office ───────────────────────────────────────────────────────────────────────
// The campus's notices and the ones for every campus, newest first.
const listNotices = async ({ campusId }) => {
  const rows = await PortalNotice.findAll({
    where: { [Op.or]: [{ campus_id: campusId }, { campus_id: null }] },
    include: INCLUDE,
    order: [['starts_on', 'DESC'], ['id', 'DESC']],
    limit: 300,
  });
  return { notices: rows.map(noticeDto) };
};

const clean = async (campusId, d, { canShare }) => {
  const title = String(d.title ?? '').trim();
  if (!title) throw new ApiError(422, 'Write a title');
  const allCampuses = Boolean(d.allCampuses);
  if (allCampuses && !canShare) throw new ApiError(403, 'Only the Super Admin or School Admin can post a notice for all campuses');
  const startsOn = d.startsOn || localToday();
  const endsOn = d.endsOn || null;
  if (endsOn && endsOn < startsOn) throw new ApiError(422, 'The last day cannot be before the first day');
  const audience = ['everyone', 'students', 'staff'].includes(d.audience) ? d.audience : 'everyone';
  let classGroupId = null;
  if (d.classGroupId && audience !== 'staff') {
    if (allCampuses) throw new ApiError(422, 'A notice for one class belongs to that class’s campus');
    const cls = await ClassGroup.findOne({ where: { id: d.classGroupId, campus_id: campusId } });
    if (!cls) throw new ApiError(422, 'That class is not at this campus');
    classGroupId = cls.id;
  }
  return {
    title: title.slice(0, 200), body: d.body ? String(d.body).trim() || null : null, audience,
    campus_id: allCampuses ? null : campusId, class_group_id: classGroupId,
    starts_on: startsOn, ends_on: endsOn, is_important: Boolean(d.important), is_published: d.published !== false,
  };
};

const createNotice = async ({ campusId, data, userId, canShare }) => {
  const row = await PortalNotice.create({ ...(await clean(campusId, data, { canShare })), created_by: userId, updated_by: userId });
  return noticeDto(await PortalNotice.findByPk(row.id, { include: INCLUDE }));
};

const findForCampus = async (campusId, id, canShare) => {
  const n = await PortalNotice.findOne({ where: { id, [Op.or]: [{ campus_id: campusId }, { campus_id: null }] } });
  if (!n) throw new ApiError(404, 'Notice not found');
  if (n.campus_id === null && !canShare) throw new ApiError(403, 'This notice is for all campuses: only the Super Admin or School Admin can change it');
  return n;
};

const updateNotice = async ({ campusId, id, data, userId, canShare }) => {
  const n = await findForCampus(campusId, id, canShare);
  // moving the notice to another campus: Super Admin / School Admin only
  let target = campusId;
  if (data.campusId && Number(data.campusId) !== Number(campusId)) {
    if (!canShare) throw new ApiError(403, 'Only the Super Admin or School Admin can move a notice to another campus');
    if (!(await Campus.findByPk(data.campusId))) throw new ApiError(422, 'Campus not found');
    target = Number(data.campusId);
  }
  const merged = {
    title: data.title ?? n.title, body: data.body !== undefined ? data.body : n.body, audience: data.audience ?? n.audience,
    allCampuses: data.allCampuses !== undefined ? data.allCampuses : n.campus_id === null,
    classGroupId: data.classGroupId !== undefined ? data.classGroupId : n.class_group_id,
    startsOn: data.startsOn ?? n.starts_on, endsOn: data.endsOn !== undefined ? data.endsOn : n.ends_on,
    important: data.important ?? n.is_important, published: data.published ?? n.is_published,
  };
  await n.update({ ...(await clean(target, merged, { canShare })), updated_by: userId });
  return noticeDto(await PortalNotice.findByPk(n.id, { include: INCLUDE }));
};

const deleteNotice = async ({ campusId, id, canShare }) => {
  const n = await findForCampus(campusId, id, canShare);
  await n.destroy();
  return { ok: true };
};

// ── Readers ──────────────────────────────────────────────────────────────────────
// Live notices meant for the signed-in person: a student (their campus and class), staff (the
// campuses they hold roles at), or a whole-school account (every notice for staff / everyone).
const myNotices = async (userId) => {
  const today = localToday();
  const live = { is_published: true, starts_on: { [Op.lte]: today }, [Op.or]: [{ ends_on: null }, { ends_on: { [Op.gte]: today } }] };
  let where;
  const student = await (async () => { try { return await getMyActiveEnrollment(userId); } catch { return null; } })();
  if (student) {
    const e = student.enrollment;
    where = {
      ...live,
      audience: { [Op.in]: ['everyone', 'students'] },
      [Op.and]: [
        { [Op.or]: [{ campus_id: null }, { campus_id: e.campus_id }] },
        { [Op.or]: [{ class_group_id: null }, { class_group_id: e.class_group_id }] },
      ],
    };
  } else {
    const global = await UserGlobalRole.count({ where: { user_id: userId, is_active: 1 } });
    const held = global ? [] : await UserRoleCampus.findAll({
      where: { user_id: userId, is_active: 1 }, attributes: ['campus_id'], include: [{ model: Role, as: 'role', attributes: ['name'] }],
    });
    const campusIds = global ? null : [...new Set(held.map((r) => r.campus_id))];
    // a parent / guardian account is not staff: only notices for everyone
    const staff = global || held.some((r) => !['GUARDIAN', 'STUDENT'].includes(r.role?.name));
    where = {
      ...live,
      audience: { [Op.in]: staff ? ['everyone', 'staff'] : ['everyone'] },
      class_group_id: null,
      ...(campusIds ? { [Op.and]: [{ [Op.or]: [{ campus_id: null }, { campus_id: { [Op.in]: campusIds } }] }] } : {}),
    };
  }
  const rows = await PortalNotice.findAll({ where, include: INCLUDE, order: [['is_important', 'DESC'], ['starts_on', 'DESC'], ['id', 'DESC']], limit: 100 });
  return { notices: rows.map(noticeDto) };
};

module.exports = { listNotices, createNotice, updateNotice, deleteNotice, myNotices, noticeDto, clean, stateOf, INCLUDE };
