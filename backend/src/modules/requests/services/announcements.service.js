const { Op } = require('sequelize');
const { sequelize, PortalNotice, WebsiteAnnouncement, Campus, User } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const { clean, stateOf, INCLUDE } = require('./notices.service');

// ONE place to announce anything (Dec 2026): an announcement has a PORTAL part (a portal notice
// for everyone / students / staff / one class, seen on Home, Notices and as a pop-up) and / or a
// WEBSITE part (the public website's sliding strip and Announcements page; Super Admin / School
// Admin only). The two parts are linked by website_announcements.portal_notice_id (step 36).
// Keys: n<noticeId> (has a portal part, maybe a website part too) | w<websiteId> (website only).

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username : null);
const WEB_INCLUDE = [
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
  { model: User, as: 'creator', attributes: ['id', 'first_name', 'last_name', 'username'] },
];

const itemOf = (n, w) => {
  const src = n ?? w;
  const important = n ? n.is_important : w.is_pinned;
  const published = n ? n.is_published : w.is_published;
  return {
    key: n ? `n${n.id}` : `w${w.id}`,
    noticeId: n?.id ?? null,
    websiteId: w?.id ?? null,
    title: src.title,
    // the website's own text (without the link line added for the portal), else the notice's
    body: w ? w.body : n.body,
    campusId: src.campus_id ?? null,
    campusName: src.campus?.name ?? (src.campus_id ? null : 'Both campuses'),
    startsOn: src.starts_on,
    endsOn: src.ends_on,
    important: Boolean(important),
    published: Boolean(published),
    state: stateOf({ is_published: published, starts_on: src.starts_on, ends_on: src.ends_on }),
    audience: n ? n.audience : 'none', // in the portal: everyone | students | staff | none
    classGroupId: n?.class_group_id ?? null,
    className: n?.classGroup?.name ?? null,
    website: w ? { linkUrl: w.link_url, linkLabel: w.link_label } : null,
    createdBy: userName(src.creator),
    createdById: src.created_by ?? null,
  };
};

// The campus's announcements (and those for both campuses), newest first. Website-only ones are
// listed for whoever may change the website.
const listAnnouncements = async ({ campusId, canWebsite }) => {
  const notices = await PortalNotice.findAll({
    where: { [Op.or]: [{ campus_id: campusId }, { campus_id: null }] }, include: INCLUDE, limit: 300, order: [['starts_on', 'DESC'], ['id', 'DESC']],
  });
  const webWhere = [
    ...(notices.length ? [{ portal_notice_id: notices.map((n) => n.id) }] : []),
    ...(canWebsite ? [{ portal_notice_id: null, [Op.or]: [{ campus_id: campusId }, { campus_id: null }] }] : []),
  ];
  const webs = webWhere.length ? await WebsiteAnnouncement.findAll({ where: { [Op.or]: webWhere }, include: WEB_INCLUDE }) : [];
  const webOf = new Map(webs.filter((w) => w.portal_notice_id).map((w) => [w.portal_notice_id, w]));
  const items = [
    ...notices.map((n) => itemOf(n, webOf.get(n.id))),
    ...webs.filter((w) => !w.portal_notice_id).map((w) => itemOf(null, w)),
  ].sort((a, b) => String(b.startsOn).localeCompare(String(a.startsOn)) || String(b.key).localeCompare(String(a.key)));
  return { announcements: items, canWebsite };
};

// the existing parts of an announcement, checked for this campus and person
const partsOf = async (campusId, key, { canShare, canWebsite }, transaction) => {
  const m = /^([nw])(\d+)$/.exec(String(key ?? ''));
  if (!m) throw new ApiError(404, 'Announcement not found');
  let notice = null; let web = null;
  if (m[1] === 'n') {
    notice = await PortalNotice.findOne({ where: { id: Number(m[2]), [Op.or]: [{ campus_id: campusId }, { campus_id: null }] }, transaction, lock: transaction?.LOCK.UPDATE });
    if (!notice) throw new ApiError(404, 'Announcement not found');
    web = await WebsiteAnnouncement.findOne({ where: { portal_notice_id: notice.id }, transaction });
  } else {
    if (!canWebsite) throw new ApiError(404, 'Announcement not found');
    web = await WebsiteAnnouncement.findByPk(Number(m[2]), { transaction });
    if (!web) throw new ApiError(404, 'Announcement not found');
    notice = web.portal_notice_id ? await PortalNotice.findByPk(web.portal_notice_id, { transaction }) : null;
  }
  if (notice && notice.campus_id === null && !canShare) throw new ApiError(403, 'This announcement is for both campuses: only the Super Admin or School Admin can change it');
  if (web && !canWebsite) throw new ApiError(403, 'This announcement is also on the public website: only the Super Admin can change it');
  return { notice, web };
};

const linkOf = (url) => {
  const link = String(url ?? '').trim().slice(0, 500);
  if (link && !/^https?:\/\//i.test(link) && !/^\/(?!\/)/.test(link)) throw new ApiError(422, 'The button link must start with https:// or be a page of the website such as /admissions');
  return link || null;
};

// Create (key null) or change an announcement: data { title, body, allCampuses, campusId,
// startsOn, endsOn, important, published, audience (everyone | students | staff | none),
// classGroupId, website (bool), linkUrl, linkLabel }.
const saveAnnouncement = async ({ campusId, key = null, data, userId, canShare, canWebsite }) => {
  const audience = ['everyone', 'students', 'staff', 'none'].includes(data.audience) ? data.audience : 'everyone';
  const website = Boolean(data.website);
  if (audience === 'none' && !website) throw new ApiError(422, 'Choose where to show it: in the portal, on the website, or both');
  if (website && !canWebsite) throw new ApiError(403, 'Only the Super Admin or School Admin can put an announcement on the public website');
  const allCampuses = Boolean(data.allCampuses);
  if (allCampuses && !canShare) throw new ApiError(403, 'Only the Super Admin or School Admin can announce to both campuses');
  let target = campusId;
  if (data.campusId && Number(data.campusId) !== Number(campusId)) {
    if (!canShare) throw new ApiError(403, 'Only the Super Admin or School Admin can move an announcement to another campus');
    if (!(await Campus.findByPk(data.campusId))) throw new ApiError(422, 'Campus not found');
    target = Number(data.campusId);
  }
  // the portal fields, checked the same way as a notice (title, dates, class of that campus)
  const fields = await clean(target, { ...data, audience: audience === 'none' ? 'everyone' : audience, allCampuses }, { canShare });
  const linkUrl = website ? linkOf(data.linkUrl) : null;
  const linkLabel = linkUrl ? (String(data.linkLabel ?? '').trim().slice(0, 60) || null) : null;

  const savedKey = await sequelize.transaction(async (transaction) => {
    const { notice: oldNotice, web: oldWeb } = key ? await partsOf(campusId, key, { canShare, canWebsite }, transaction) : { notice: null, web: null };
    let notice = oldNotice;
    if (audience !== 'none') {
      const body = [fields.body, linkUrl && /^https?:/i.test(linkUrl) ? `${linkLabel || 'More'}: ${linkUrl}` : null].filter(Boolean).join('\n\n') || null;
      const values = { ...fields, body, updated_by: userId };
      if (notice) await notice.update(values, { transaction });
      else notice = await PortalNotice.create({ ...values, created_by: userId }, { transaction });
    } else if (notice) {
      if (oldWeb) await oldWeb.update({ portal_notice_id: null }, { transaction });
      await notice.destroy({ transaction });
      notice = null;
    }
    let web = oldWeb;
    if (website) {
      const values = {
        title: fields.title, body: fields.body, link_url: linkUrl, link_label: linkLabel, campus_id: fields.campus_id,
        starts_on: fields.starts_on, ends_on: fields.ends_on, is_pinned: fields.is_important, is_published: fields.is_published,
        portal_notice_id: notice?.id ?? null, updated_by: userId,
      };
      if (web) await web.update(values, { transaction });
      else web = await WebsiteAnnouncement.create({ ...values, created_by: userId }, { transaction });
    } else if (web) {
      await web.destroy({ transaction });
      web = null;
    }
    return notice ? `n${notice.id}` : `w${web.id}`;
  });
  // "Also send as a message": to the parents / staff it is for (only what is in the portal)
  const noticeId = savedKey.startsWith('n') ? Number(savedKey.slice(1)) : null;
  if (noticeId && data.sendMessage) tell('announcement', noticeId);
  else if (noticeId && !fields.is_published) tell('announcementGone', noticeId);
  return readOne(savedKey);
};

const readOne = async (key) => {
  const [, kind, id] = /^([nw])(\d+)$/.exec(key);
  if (kind === 'n') {
    const n = await PortalNotice.findByPk(Number(id), { include: INCLUDE });
    const w = await WebsiteAnnouncement.findOne({ where: { portal_notice_id: n.id }, include: WEB_INCLUDE });
    return itemOf(n, w);
  }
  return itemOf(null, await WebsiteAnnouncement.findByPk(Number(id), { include: WEB_INCLUDE }));
};

const deleteAnnouncement = async ({ campusId, key, canShare, canWebsite }) => {
  let gone = null;
  await sequelize.transaction(async (transaction) => {
    const { notice, web } = await partsOf(campusId, key, { canShare, canWebsite }, transaction);
    if (web) await web.destroy({ transaction });
    if (notice) await notice.destroy({ transaction });
    gone = notice?.id ?? null;
  });
  if (gone) tell('announcementGone', gone);
  return { ok: true };
};

module.exports = { listAnnouncements, saveAnnouncement, deleteAnnouncement };
