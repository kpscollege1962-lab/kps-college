const { Op, fn, literal } = require('sequelize');
const {
  WebsiteAnnouncement, WebsiteGalleryPhoto, WebsiteContent, Campus, AcademicSession, Enrollment, StaffPosting, PortalNotice,
  EntryTest, EntryTestPaper, ClassGroup,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { saveBuffer, removeFile, extOf } = require('../../../utils/localFiles');
const { localToday } = require('../../rota/utils/localDate');
const { DEFAULTS, SECTIONS, merge } = require('../utils/defaults');

// Public website: what visitors see (no sign-in) and what Super Admin / School Admin edit.

const IMAGE_EXT = ['jpg', 'png', 'webp'];
const GALLERY_FOLDER = 'website/gallery';
const PRINCIPAL_FOLDER = 'website/principal';

// ── DTOs ──────────────────────────────────────────────────────────────────────────────────────
const isLive = (a, today) => a.is_published && a.starts_on <= today && (!a.ends_on || a.ends_on >= today);
const announcementDto = (a, today = localToday()) => ({
  id: a.id,
  title: a.title,
  body: a.body,
  linkUrl: a.link_url,
  linkLabel: a.link_label,
  campusId: a.campus_id,
  campusName: a.campus?.name ?? null,
  startsOn: a.starts_on,
  endsOn: a.ends_on,
  isPinned: Boolean(a.is_pinned),
  isPublished: Boolean(a.is_published),
  live: isLive(a, today),
  // who also sees it in the school portal (a linked notice): none | everyone | students | staff
  portalAudience: a.portalNotice?.audience ?? 'none',
  createdBy: a.creator ? [a.creator.first_name, a.creator.last_name].filter(Boolean).join(' ') : null,
  updatedAt: a.updated_at ?? a.updatedAt,
});
const photoDto = (p) => ({
  id: p.id,
  album: p.album,
  caption: p.caption,
  url: p.image_url,
  campusId: p.campus_id,
  campusName: p.campus?.name ?? null,
  isFeatured: Boolean(p.is_featured),
  isPublished: Boolean(p.is_published),
  sortOrder: p.sort_order,
  createdAt: p.created_at ?? p.createdAt,
});

// ── Page text ─────────────────────────────────────────────────────────────────────────────────
const str = (v, max = 2000) => (v == null ? '' : String(v).trim().slice(0, max));
const strList = (v, max = 300, limit = 30) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, limit) : []);
const safeUrl = (v) => {
  const s = str(v, 500);
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  throw new ApiError(422, `"${s.slice(0, 60)}" is not a web link: it must start with https://`);
};

// Only known fields, cleaned and size-limited. Photos are set by their own upload endpoint.
const cleanSection = (section, data, current) => {
  const d = data ?? {};
  switch (section) {
    case 'general':
      return {
        schoolName: str(d.schoolName, 150) || DEFAULTS.general.schoolName,
        shortName: str(d.shortName, 30),
        tagline: str(d.tagline, 200),
        heroTitle: str(d.heroTitle, 150),
        heroText: str(d.heroText, 600),
        established: str(d.established, 10),
        showNumbers: d.showNumbers !== false,
        highlights: (Array.isArray(d.highlights) ? d.highlights : [])
          .map((h) => ({ title: str(h?.title, 80), text: str(h?.text, 300) }))
          .filter((h) => h.title)
          .slice(0, 8),
      };
    case 'about':
      return { intro: str(d.intro, 2000), history: str(d.history, 6000), vision: str(d.vision, 2000), mission: str(d.mission, 2000), values: strList(d.values, 60, 12) };
    case 'principal':
      return { name: str(d.name, 120), designation: str(d.designation, 80), message: str(d.message, 6000), photoUrl: current.photoUrl ?? null, photoPublicId: current.photoPublicId ?? null };
    case 'admissions':
      return { intro: str(d.intro, 3000), steps: strList(d.steps, 300, 12), documents: strList(d.documents, 200, 20) };
    case 'contact':
      return {
        address: str(d.address, 300), phones: strList(d.phones, 30, 6), email: str(d.email, 150),
        facebook: safeUrl(d.facebook), whatsapp: str(d.whatsapp, 30), mapUrl: safeUrl(d.mapUrl), officeHours: str(d.officeHours, 200),
      };
    case 'campuses': {
      const out = {};
      for (const [id, c] of Object.entries(d)) {
        if (!/^\d+$/.test(id)) continue;
        out[id] = {
          description: str(c?.description, 1500), address: str(c?.address, 300), phone: str(c?.phone, 30),
          mapUrl: safeUrl(c?.mapUrl), photoId: Number(c?.photoId) || null,
        };
      }
      return out;
    }
    default:
      throw new ApiError(404, 'Unknown section');
  }
};

const readContent = async () => {
  const rows = await WebsiteContent.findAll();
  const saved = new Map(rows.map((r) => [r.section, r.data]));
  return Object.fromEntries(SECTIONS.map((s) => [s, merge(s, saved.get(s))]));
};

const saveSection = async (section, data, userId) => {
  if (!SECTIONS.includes(section)) throw new ApiError(404, 'Unknown section');
  const row = await WebsiteContent.findOne({ where: { section } });
  const current = merge(section, row?.data);
  const clean = cleanSection(section, data, current);
  if (row) await row.update({ data: clean, updated_by: userId });
  else await WebsiteContent.create({ section, data: clean, updated_by: userId });
  return merge(section, clean);
};

// judged by the first bytes only (never by the file name)
const checkImage = (file) => {
  if (!file?.buffer?.length) throw new ApiError(422, 'Choose a picture to upload');
  if (!IMAGE_EXT.includes(extOf(file.buffer, ''))) throw new ApiError(422, `"${file.originalname ?? 'This file'}" is not a JPG, PNG or WebP picture`);
};

const savePrincipalPhoto = async (file, userId) => {
  checkImage(file);
  const saved = saveBuffer(file.buffer, PRINCIPAL_FOLDER, { originalName: file.originalname });
  const row = await WebsiteContent.findOne({ where: { section: 'principal' } });
  const current = merge('principal', row?.data);
  const next = { ...current, photoUrl: saved.url, photoPublicId: saved.public_id };
  if (row) await row.update({ data: next, updated_by: userId });
  else await WebsiteContent.create({ section: 'principal', data: next, updated_by: userId });
  if (current.photoPublicId) removeFile(current.photoPublicId);
  return next;
};

const removePrincipalPhoto = async (userId) => {
  const row = await WebsiteContent.findOne({ where: { section: 'principal' } });
  if (!row) return merge('principal', null);
  const current = merge('principal', row.data);
  if (current.photoPublicId) removeFile(current.photoPublicId);
  const next = { ...current, photoUrl: null, photoPublicId: null };
  await row.update({ data: next, updated_by: userId });
  return next;
};

// ── Announcements ─────────────────────────────────────────────────────────────────────────────
const ANN_INCLUDE = [
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
  { model: PortalNotice, as: 'portalNotice', attributes: ['id', 'audience'] },
];

// The announcement in the people's portal accounts: a notice kept in step with it (title, text,
// campus, dates, important, shown). audience = none | everyone | students | staff; undefined =
// keep the current choice (an edit of a linked announcement updates its notice).
const syncPortalNotice = async (a, audience, userId) => {
  const linked = a.portal_notice_id ? await PortalNotice.findByPk(a.portal_notice_id) : null;
  const want = audience === undefined ? (linked ? linked.audience : 'none') : audience;
  if (want === 'none') {
    if (linked) await linked.destroy();
    if (a.portal_notice_id) await a.update({ portal_notice_id: null });
    return;
  }
  const link = a.link_url ? `\n\n${a.link_label || 'More'}: ${a.link_url}` : '';
  const fields = {
    title: a.title, body: `${a.body ?? ''}${link}`.trim() || null, audience: want,
    campus_id: a.campus_id ?? null, class_group_id: null, starts_on: a.starts_on, ends_on: a.ends_on ?? null,
    is_important: Boolean(a.is_pinned), is_published: Boolean(a.is_published), updated_by: userId,
  };
  if (linked) await linked.update(fields);
  else {
    const n = await PortalNotice.create({ ...fields, created_by: userId });
    await a.update({ portal_notice_id: n.id });
  }
};

const campusList = async () => (await Campus.findAll({ attributes: ['id', 'name'], order: [['id', 'ASC']], raw: true }));

const assertCampus = async (campusId) => {
  if (campusId && !(await Campus.findByPk(campusId))) throw new ApiError(422, 'Unknown campus');
};

const announcementFields = (d) => {
  const out = {};
  if (d.title !== undefined) out.title = str(d.title, 200);
  if (d.body !== undefined) out.body = str(d.body, 5000) || null;
  if (d.linkUrl !== undefined) {
    const link = str(d.linkUrl, 500);
    if (link && !/^https?:\/\//i.test(link) && !/^\/(?!\/)/.test(link)) throw new ApiError(422, 'The link must start with https:// or be a page of this website such as /admissions');
    out.link_url = link || null;
  }
  if (d.linkLabel !== undefined) out.link_label = str(d.linkLabel, 60) || null;
  if (d.campusId !== undefined) out.campus_id = d.campusId || null;
  if (d.startsOn !== undefined) out.starts_on = d.startsOn;
  if (d.endsOn !== undefined) out.ends_on = d.endsOn || null;
  if (d.isPinned !== undefined) out.is_pinned = Boolean(d.isPinned);
  if (d.isPublished !== undefined) out.is_published = Boolean(d.isPublished);
  return out;
};

const checkDates = (startsOn, endsOn) => {
  if (endsOn && startsOn && endsOn < startsOn) throw new ApiError(422, 'The end date is before the start date');
};

const listAnnouncements = async () => {
  const rows = await WebsiteAnnouncement.findAll({
    include: [...ANN_INCLUDE, { association: 'creator', attributes: ['id', 'first_name', 'last_name', 'gender'] }],
    order: [['is_pinned', 'DESC'], ['starts_on', 'DESC'], ['id', 'DESC']],
  });
  const today = localToday();
  return { today, campuses: await campusList(), announcements: rows.map((a) => announcementDto(a, today)) };
};

const createAnnouncement = async (data, userId) => {
  const fields = announcementFields({ startsOn: localToday(), isPublished: true, ...data });
  if (!fields.title) throw new ApiError(422, 'Write a title');
  checkDates(fields.starts_on, fields.ends_on);
  await assertCampus(fields.campus_id);
  const a = await WebsiteAnnouncement.create({ ...fields, created_by: userId, updated_by: userId });
  await syncPortalNotice(a, data.portalAudience ?? 'none', userId);
  return announcementDto(await a.reload({ include: ANN_INCLUDE }));
};

const updateAnnouncement = async (id, data, userId) => {
  const a = await WebsiteAnnouncement.findByPk(id);
  if (!a) throw new ApiError(404, 'Announcement not found');
  const fields = announcementFields(data);
  if (fields.title === '') throw new ApiError(422, 'Write a title');
  checkDates(fields.starts_on ?? a.starts_on, fields.ends_on === undefined ? a.ends_on : fields.ends_on);
  await assertCampus(fields.campus_id);
  await a.update({ ...fields, updated_by: userId });
  await syncPortalNotice(a, data.portalAudience, userId);
  return announcementDto(await a.reload({ include: ANN_INCLUDE }));
};

const deleteAnnouncement = async (id) => {
  const a = await WebsiteAnnouncement.findByPk(id);
  if (!a) throw new ApiError(404, 'Announcement not found');
  if (a.portal_notice_id) await PortalNotice.destroy({ where: { id: a.portal_notice_id } });
  await a.destroy();
  return { id };
};

// ── Gallery ───────────────────────────────────────────────────────────────────────────────────
const PHOTO_ORDER = [['album', 'ASC'], ['sort_order', 'ASC'], ['id', 'DESC']];

const listGallery = async () => {
  const rows = await WebsiteGalleryPhoto.findAll({ include: ANN_INCLUDE, order: PHOTO_ORDER });
  return { campuses: await campusList(), photos: rows.map(photoDto) };
};

// Several pictures at once into one album. A picture that is not an image stops the whole upload
// before anything is saved.
const addPhotos = async ({ files, album, caption, campusId, isFeatured }, userId) => {
  if (!files?.length) throw new ApiError(422, 'Choose one or more pictures');
  files.forEach(checkImage);
  await assertCampus(campusId);
  const albumName = str(album, 80) || 'General';
  const saved = [];
  try {
    for (const f of files) saved.push(saveBuffer(f.buffer, GALLERY_FOLDER, { originalName: f.originalname }));
    const rows = await WebsiteGalleryPhoto.bulkCreate(saved.map((s) => ({
      album: albumName, caption: str(caption, 200) || null, image_url: s.url, image_public_id: s.public_id,
      campus_id: campusId || null, is_featured: Boolean(isFeatured), is_published: true, uploaded_by: userId,
    })));
    return { added: rows.length };
  } catch (err) {
    saved.forEach((s) => removeFile(s.public_id));
    throw err;
  }
};

const updatePhoto = async (id, d) => {
  const p = await WebsiteGalleryPhoto.findByPk(id);
  if (!p) throw new ApiError(404, 'Picture not found');
  const fields = {};
  if (d.album !== undefined) fields.album = str(d.album, 80) || 'General';
  if (d.caption !== undefined) fields.caption = str(d.caption, 200) || null;
  if (d.campusId !== undefined) { await assertCampus(d.campusId); fields.campus_id = d.campusId || null; }
  if (d.isFeatured !== undefined) fields.is_featured = Boolean(d.isFeatured);
  if (d.isPublished !== undefined) fields.is_published = Boolean(d.isPublished);
  if (d.sortOrder !== undefined) fields.sort_order = d.sortOrder;
  await p.update(fields);
  return photoDto(await p.reload({ include: ANN_INCLUDE }));
};

const renameAlbum = async ({ from, to }) => {
  const name = str(to, 80);
  if (!name) throw new ApiError(422, 'Write the new album name');
  const [n] = await WebsiteGalleryPhoto.update({ album: name }, { where: { album: from } });
  return { renamed: n };
};

const deletePhoto = async (id) => {
  const p = await WebsiteGalleryPhoto.findByPk(id);
  if (!p) throw new ApiError(404, 'Picture not found');
  await p.destroy();
  removeFile(p.image_public_id);
  return { id };
};

// ── Public (no sign-in) ───────────────────────────────────────────────────────────────────────
const liveWhere = (today) => ({
  is_published: true,
  starts_on: { [Op.lte]: today },
  [Op.or]: [{ ends_on: null }, { ends_on: { [Op.gte]: today } }],
});

const publicNumbers = async () => {
  // a student has one active enrollment (two sessions may be active at once): count those
  const live = (await AcademicSession.findAll({ where: { status: 'active' }, attributes: ['id'] })).map((s) => s.id);
  const [students, staffRows, campuses] = await Promise.all([
    live.length ? Enrollment.count({ where: { session_id: live, status: 'active' } }) : 0,
    StaffPosting.findAll({ where: { is_active: 1 }, attributes: [[fn('COUNT', literal('DISTINCT staff_id')), 'n']], raw: true }),
    Campus.count({ where: { is_active: 1 } }),
  ]);
  return [
    { key: 'students', label: 'Students', value: students },
    { key: 'staff', label: 'Teachers and staff', value: Number(staffRows[0]?.n ?? 0) },
    { key: 'campuses', label: 'Campuses', value: campuses },
  ].filter((n) => n.value > 0);
};

const publicCampuses = async (content) => {
  const campuses = await Campus.findAll({ where: { is_active: 1 }, attributes: ['id', 'name', 'address', 'phone', 'email'], order: [['id', 'ASC']] });
  const photoIds = Object.values(content.campuses).map((c) => c.photoId).filter(Boolean);
  const photos = photoIds.length ? await WebsiteGalleryPhoto.findAll({ where: { id: photoIds, is_published: true }, attributes: ['id', 'image_url'] }) : [];
  const urlOf = new Map(photos.map((p) => [p.id, p.image_url]));
  return campuses.map((c) => {
    const extra = content.campuses[c.id] ?? {};
    return {
      id: c.id,
      name: c.name,
      description: extra.description || '',
      address: extra.address || c.address || '',
      phone: extra.phone || c.phone || '',
      email: c.email || '',
      mapUrl: extra.mapUrl || '',
      photoUrl: urlOf.get(extra.photoId) ?? null,
    };
  });
};

// The open entry tests (Admissions): date still ahead (or not set) and registration open.
const openTests = async () => {
  const today = localToday();
  const tests = await EntryTest.findAll({
    where: { status: 'open', [Op.or]: [{ test_date: null }, { test_date: { [Op.gte]: today } }] },
    include: [
      { model: Campus, as: 'campus', attributes: ['id', 'name'] },
      { model: EntryTestPaper, as: 'papers', attributes: ['class_group_id'], include: [{ model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] }] },
    ],
    order: [['test_date', 'ASC'], ['id', 'ASC']],
  });
  return tests.map((t) => {
    const classes = new Map();
    for (const p of t.papers ?? []) if (p.classGroup) classes.set(p.classGroup.id, { id: p.classGroup.id, name: p.classGroup.name, level: p.classGroup.level ?? 0 });
    return {
      id: t.id,
      name: t.name,
      campusName: t.campus?.name ?? '',
      date: t.test_date,
      time: t.start_time ? String(t.start_time).slice(0, 5) : null,
      venue: t.venue,
      fee: Number(t.fee_amount ?? 0),
      instructions: t.instructions,
      classes: [...classes.values()].sort((a, b) => a.level - b.level || String(a.name).localeCompare(String(b.name))),
    };
  });
};

const publicSite = async () => {
  const today = localToday();
  const content = await readContent();
  const [announcements, slides, latest, campuses, numbers, tests] = await Promise.all([
    WebsiteAnnouncement.findAll({ where: liveWhere(today), include: ANN_INCLUDE, order: [['is_pinned', 'DESC'], ['starts_on', 'DESC'], ['id', 'DESC']], limit: 20 }),
    WebsiteGalleryPhoto.findAll({ where: { is_published: true, is_featured: true }, order: [['sort_order', 'ASC'], ['id', 'DESC']], limit: 12 }),
    WebsiteGalleryPhoto.findAll({ where: { is_published: true }, order: [['id', 'DESC']], limit: 8 }),
    publicCampuses(content),
    content.general.showNumbers ? publicNumbers() : [],
    openTests(),
  ]);
  const { general, about, admissions, contact, principal } = content;
  return {
    today,
    content: { general, about, admissions, contact, principal: { name: principal.name, designation: principal.designation, message: principal.message, photoUrl: principal.photoUrl } },
    campuses,
    numbers,
    announcements: announcements.map((a) => announcementDto(a, today)),
    slides: slides.map(photoDto),
    latestPhotos: latest.map(photoDto),
    openTests: tests.length,
  };
};

// Announcements page: the current ones, then the last year's earlier ones.
const publicAnnouncements = async () => {
  const today = localToday();
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
  const rows = await WebsiteAnnouncement.findAll({
    where: { is_published: true, starts_on: { [Op.lte]: today, [Op.gte]: yearAgo } },
    include: ANN_INCLUDE,
    order: [['is_pinned', 'DESC'], ['starts_on', 'DESC'], ['id', 'DESC']],
    limit: 100,
  });
  const list = rows.map((a) => announcementDto(a, today));
  return { today, current: list.filter((a) => a.live), earlier: list.filter((a) => !a.live) };
};

const publicGallery = async () => {
  const rows = await WebsiteGalleryPhoto.findAll({ where: { is_published: true }, include: ANN_INCLUDE, order: PHOTO_ORDER });
  const photos = rows.map(photoDto);
  const albums = new Map();
  for (const p of photos) {
    if (!albums.has(p.album)) albums.set(p.album, { name: p.album, count: 0, cover: p.url, newest: p.id });
    const a = albums.get(p.album);
    a.count += 1;
    if (p.id > a.newest) a.newest = p.id;
  }
  return { albums: [...albums.values()].sort((a, b) => b.newest - a.newest), photos };
};

const publicAdmissions = async () => {
  const content = await readContent();
  return { content: content.admissions, contact: content.contact, tests: await openTests() };
};

// For the admin page: every section + the campus list (for the per-campus text).
const adminContent = async () => {
  const [content, campuses] = await Promise.all([
    readContent(),
    Campus.findAll({ attributes: ['id', 'name', 'address', 'phone'], order: [['id', 'ASC']] }),
  ]);
  return { content, campuses: campuses.map((c) => c.get({ plain: true })) };
};

module.exports = {
  readContent, saveSection, savePrincipalPhoto, removePrincipalPhoto, adminContent,
  listAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement,
  listGallery, addPhotos, updatePhoto, renameAlbum, deletePhoto,
  publicSite, publicAnnouncements, publicGallery, publicAdmissions,
};
