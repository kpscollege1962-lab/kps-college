// Cards & certificates: templates (designs), issuing them to students / staff, the person's own
// cards (My cards & certificates) and the public QR check.
// Super Admin + School Admin: every campus, and templates shared by all campuses (campus_id NULL).
// Campus Admin: their own campus. Principal: view only. (CASL CardTemplate / CardIssue.)
const crypto = require('crypto');
const { Op } = require('sequelize');
const {
  sequelize, CardTemplate, CardIssue, CardIssueItem, CardTemplateUse, Campus, User, UserGlobalRole, Student, Staff, WebsiteContent, Enrollment,
} = require('../../../models');
const { TEMPLATE_KINDS, PRINTOUT_KINDS, STAFF_PRINTOUTS, DOCUMENT_KINDS } = require('../../../constants/cardKinds');
const ApiError = require('../../../utils/ApiError');
const { saveBuffer, extOf } = require('../../../utils/localFiles');
const { listPhotos } = require('../../photos/services/photos.service');
const { cleanDesign } = require('../utils/design');
const { activeSession, commonData, peopleData, leaversData, day, shortDate, longDate } = require('../utils/cardData');

// a school leaving certificate (SLC): a certificate whose title / design name says "leaving" / SLC;
// a character certificate: "character" (Jan 2027: SLC = students who left, character = passed out)
const { isLeavingCert, isCharacterCert, SLC_LEFT, PASSED_OUT } = require('../utils/certKinds');
// which students a certificate goes to (peopleData options)
const whoGets = (template, title, audience) => {
  if (audience !== 'student') return {};
  if (isLeavingCert(template, title)) return { leavers: true };
  if (isCharacterCert(template, title)) return { leavers: PASSED_OUT, current: false };
  return {};
};
const { merge } = require('../../website/utils/defaults');
// signatures are cancelled when a certificate changes (step 52); required lazily (it requires us back)
const signatures = () => require('../../signatures/services/signatures.service');

const KINDS = TEMPLATE_KINDS;
// printout designs (admit card, result card, fee card, roll slip) are filled with students' /
// applicants' details: their "for" is always students
const audienceFor = (kind, audience) => (STAFF_PRINTOUTS.includes(kind) ? 'staff' : PRINTOUT_KINDS.includes(kind) ? 'student' : ['student', 'staff', 'any'].includes(audience) ? audience : 'student');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : null);

// Super Admin / School Admin (global roles) may make templates shared by every campus.
const isGlobal = async (userId) => (await UserGlobalRole.count({ where: { user_id: userId, is_active: 1 } })) > 0;

// ── Templates ────────────────────────────────────────────────────────────────
const templateDto = (t) => ({
  id: t.id,
  name: t.name,
  kind: t.kind,
  audience: t.audience,
  category: t.category ?? null,
  shared: t.campus_id == null,
  campusId: t.campus_id,
  design: t.design,
  archived: Boolean(t.is_archived),
  updatedAt: t.updatedAt,
  updatedBy: userName(t.editor),
});

const findTemplate = async (campusId, id) => {
  const t = await CardTemplate.findOne({
    where: { id, [Op.or]: [{ campus_id: null }, { campus_id: campusId }] },
    include: [{ model: User, as: 'editor', attributes: ['id', 'first_name', 'last_name'] }],
  });
  if (!t) throw new ApiError(404, 'Template not found');
  return t;
};

const assertMayEdit = async (t, userId) => {
  if (t.campus_id == null && !(await isGlobal(userId))) {
    throw new ApiError(403, 'This template is shared by every campus: only Super Admin or School Admin can change it. Make a copy to change it for your campus.');
  }
};

const listTemplates = async (campusId, userId, { archived = false } = {}) => {
  const rows = await CardTemplate.findAll({
    where: { [Op.or]: [{ campus_id: null }, { campus_id: campusId }], is_archived: Boolean(archived) },
    include: [{ model: User, as: 'editor', attributes: ['id', 'first_name', 'last_name'] }],
    order: [['updatedAt', 'DESC']],
  });
  return { canShare: await isGlobal(userId), templates: rows.map(templateDto) };
};

const getTemplate = async (campusId, id) => templateDto(await findTemplate(campusId, id));

// a document's category: spaces tidied; the spelling of a category already used is kept ("letters" -> "Letters")
const categoryFor = async (campusId, value) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const used = await CardTemplate.findAll({
    where: { [Op.or]: [{ campus_id: null }, { campus_id: campusId }], category: { [Op.ne]: null } }, attributes: ['category'], raw: true,
  });
  return used.map((u) => u.category).find((c) => c.toLowerCase() === text.toLowerCase()) ?? text;
};

const createTemplate = async (campusId, userId, { name, kind, audience, design, shared, category }) => {
  if (shared && !(await isGlobal(userId))) throw new ApiError(403, 'Only Super Admin or School Admin can share a template with every campus');
  const t = await CardTemplate.create({
    campus_id: shared ? null : campusId,
    name: name.trim(),
    kind: KINDS.includes(kind) ? kind : 'other',
    audience: audienceFor(kind, audience),
    design: cleanDesign(design),
    category: await categoryFor(campusId, category),
    created_by: userId,
    updated_by: userId,
  });
  return getTemplate(campusId, t.id);
};

const updateTemplate = async (campusId, userId, id, data) => {
  const t = await findTemplate(campusId, id);
  await assertMayEdit(t, userId);
  const patch = { updated_by: userId };
  if (data.name !== undefined) patch.name = data.name.trim();
  if (data.kind !== undefined && KINDS.includes(data.kind)) patch.kind = data.kind;
  if (data.audience !== undefined || patch.kind) patch.audience = audienceFor(patch.kind ?? t.kind, data.audience ?? t.audience);
  // a design in use for a printout keeps its kind (else that printout would print another kind)
  if (patch.kind && patch.kind !== t.kind && await CardTemplateUse.count({ where: { template_id: t.id } })) {
    throw new ApiError(409, 'This design is in use for a printout (Printouts tab): choose another design there first');
  }
  if (data.design !== undefined) patch.design = cleanDesign(data.design);
  if (data.category !== undefined) patch.category = await categoryFor(campusId, data.category);
  if (data.archived !== undefined) patch.is_archived = Boolean(data.archived);
  if (data.shared !== undefined) {
    if (!(await isGlobal(userId))) throw new ApiError(403, 'Only Super Admin or School Admin can share a template with every campus');
    patch.campus_id = data.shared ? null : campusId;
  }
  await t.update(patch);
  return getTemplate(campusId, t.id);
};

// A picture for a design (logo, signature, background): JPG / PNG / WebP, checked by its bytes.
const uploadAsset = async (file) => {
  if (!file?.buffer?.length) throw new ApiError(422, 'Choose a picture');
  const ext = extOf(file.buffer, '');
  if (!['jpg', 'png', 'webp'].includes(ext)) throw new ApiError(422, 'Only JPG, PNG or WebP pictures');
  const saved = saveBuffer(file.buffer, 'cards', { originalName: `x.${ext}` });
  return { url: saved.secure_url };
};

// ── People (the issue picker and the designer's preview) ─────────────────────
// ── No second copy of a card while the first one is still in force ─────────────
// A card is LIVE while neither it nor its issue is withdrawn and it has not expired ("valid
// until" empty or today or later). The same card again is refused until the live one is
// withdrawn or has expired:
//   - ID cards: ONE live ID card per person (any ID card design, any campus);
//   - certificates / other: the same design with the same own line (a merit certificate for
//     another achievement is a different line, so it is allowed).
const sameCardWhere = (kind, templateId) => (kind === 'id_card' ? { kind: 'id_card' } : { template_id: templateId });
const liveIssueWhere = () => ({ status: 'issued', [Op.or]: [{ valid_until: null }, { valid_until: { [Op.gte]: today() } }] });
const isLiveIssue = (issue) => issue.status === 'issued' && (!issue.valid_until || day(issue.valid_until) >= today());
const lineOf = (text) => String(text ?? '').trim().toLowerCase();

// person id -> their live cards like this one ({ code, title, validUntil, extraText, issueId })
const liveCardsOf = async ({ audience, ids, kind, templateId, exceptIssueId = null, exceptItemId = null, transaction }) => {
  if (!ids.length) return new Map();
  const col = audience === 'staff' ? 'staff_id' : 'student_id';
  const items = await CardIssueItem.findAll({
    where: { [col]: ids, status: 'issued', ...(exceptItemId ? { id: { [Op.ne]: exceptItemId } } : {}) },
    attributes: ['id', 'student_id', 'staff_id', 'code', 'extra_text'],
    include: [{
      model: CardIssue, as: 'issue', required: true, attributes: ['id', 'title', 'valid_until', 'kind'],
      where: { ...liveIssueWhere(), ...sameCardWhere(kind, templateId), ...(exceptIssueId ? { id: { [Op.ne]: exceptIssueId } } : {}) },
    }],
    transaction,
  });
  const out = new Map();
  for (const it of items) {
    const pid = it[col];
    if (!out.has(pid)) out.set(pid, []);
    out.get(pid).push({ code: it.code, title: it.issue.title, validUntil: day(it.issue.valid_until), extraText: it.extra_text, issueId: it.issue.id });
  }
  return out;
};

// refuses (409) when any of these people still has the same card in force
const assertNoLiveCopy = async ({ audience, kind, templateId, people, names, exceptIssueId, exceptItemId, transaction }) => {
  const live = await liveCardsOf({ audience, ids: people.map((p) => p.id), kind, templateId, exceptIssueId, exceptItemId, transaction });
  const clashes = [];
  for (const p of people) {
    const same = (live.get(p.id) ?? []).filter((c) => kind === 'id_card' || lineOf(c.extraText) === lineOf(p.extraText));
    if (same.length) {
      const c = same[0];
      clashes.push(`${names(p.id)} (card ${c.code}, ${c.validUntil ? `valid until ${shortDate(c.validUntil)}` : 'no end date'})`);
    }
  }
  if (clashes.length) {
    const what = kind === 'id_card' ? 'an ID card' : 'this card';
    throw new ApiError(409, `Already ${clashes.length === 1 ? 'has' : 'have'} ${what} in force: ${clashes.slice(0, 10).join('; ')}${clashes.length > 10 ? ` and ${clashes.length - 10} more` : ''}. Withdraw the old card first (Issued → open it → Withdraw), or issue again after it expires.`);
  }
};

// templateId (optional): each row also says whether the person already has that card in force
// (`liveCard`); for an ID card such a person cannot be ticked (`blocked`).
const listPeople = async (campusId, { type, classGroupId, sectionId, search, templateId, sessionId }) => {
  const res = await listPhotos({ campusId, sessionId, kind: type === 'staff' ? 'staff' : 'students', classGroupId, sectionId, search });
  if (!templateId) return res;
  const template = await findTemplate(campusId, templateId);
  const audience = type === 'staff' ? 'staff' : 'student';
  // a leaving certificate: the students who LEFT this campus are listed too (after the current
  // ones), with when and why they left, so the SLC is issued after "Left school"
  let rows = res.rows ?? [];
  // a character certificate: ONLY the students who passed out (completed the last class here)
  const character = audience === 'student' && isCharacterCert(template);
  if (character) rows = [];
  if (audience === 'student' && (isLeavingCert(template) || character)) {
    const here = new Set(rows.map((r) => r.id));
    const left = [...(await leaversData(campusId, null, character ? PASSED_OUT : SLC_LEFT)).entries()].filter(([id]) => !here.has(id));
    rows = [...rows, ...left.map(([id, d]) => ({
      id, name: d.name, fatherName: d.father_name, code: d.gr_no, classNo: d.roll_no ? Number(d.roll_no) : null,
      classGroupId: d._ctx.classGroupId, sectionId: d._ctx.sectionId, className: d.class_name || null, sectionName: d.section || null,
      photoUrl: d.photo || null, left: d._left,
    }))];
  }
  const live = await liveCardsOf({ audience, ids: rows.map((r) => r.id), kind: template.kind, templateId: template.id });
  return {
    ...res,
    leaving: audience === 'student' && isLeavingCert(template),
    character,
    rows: rows.map((r) => {
      const c = live.get(r.id)?.[0];
      return c ? { ...r, liveCard: { code: c.code, title: c.title, validUntil: c.validUntil, extraText: c.extraText, blocked: template.kind === 'id_card' } } : r;
    }),
  };
};

const personPreview = async (campusId, type, id) => {
  const { map } = await peopleData(campusId, type, [id], { leavers: [...SLC_LEFT, ...PASSED_OUT] });
  const d = map.get(id);
  if (!d) throw new ApiError(404, type === 'staff' ? 'This staff member is not at this campus' : 'This student is not in this campus this session');
  const { _sort, _left, ...data } = d; // eslint-disable-line no-unused-vars
  return { data };
};

// the campus's own school / campus details + letterhead for previews before a person is chosen
const campusSample = async (campusId) => ({ data: await commonData(campusId, await activeSession().catch(() => null)) });

// ── The school's own documents (kind 'document'): printed for chosen people ─────
// Returns the design and each person's details (the order given), with the document's name as
// {title}, the date as {issue_date}, and an optional line for everyone as {extra}. Nothing is kept.
const documentPrint = async (campusId, templateId, { audience, ids, date, extraText }) => {
  const template = await findTemplate(campusId, templateId);
  if (!DOCUMENT_KINDS.includes(template.kind)) throw new ApiError(422, 'This design is not one of the school\'s documents');
  if (template.is_archived) throw new ApiError(422, 'This document is put away: bring it back first');
  if (template.audience !== 'any' && template.audience !== audience) {
    throw new ApiError(422, `This document is for ${template.audience === 'staff' ? 'staff' : 'students'}`);
  }
  const unique = [...new Set(ids.map(Number))];
  if (!unique.length) throw new ApiError(422, 'Tick who to print it for');
  const { map } = await peopleData(campusId, audience, unique);
  const missing = unique.filter((pid) => !map.has(pid));
  if (missing.length) throw new ApiError(422, `${missing.length} of the chosen people are not at this campus this session`);
  const on = date || today();
  const common = {
    title: template.name ?? '', issue_date: shortDate(on), issue_date_long: longDate(on), valid_until: '', code: '',
    extra: String(extraText ?? '').trim().slice(0, 300),
  };
  return {
    design: template.design,
    name: template.name,
    items: unique.map((pid) => {
      const { _sort, ...d } = map.get(pid); // eslint-disable-line no-unused-vars
      return { id: pid, data: { ...d, ...common } };
    }),
  };
};

// ── Printouts: which design each printout uses at a campus ─────────────────────
// admit_card (Exams → Roll numbers & admit cards, My exams), result_card (Results & DMCs, My exams),
// fee_card (Fees), roll_slip (Entry tests → Applicants) …
// mode (Dec 2026, user's choice "ready-made designs the default for all prints"):
//   template  a design chosen in Printouts (row with template_id)
//   builtin   the page's old built-in layout, chosen on purpose (row with template_id NULL)
//   default   nothing chosen (no row, or the chosen design is put away): the READY-MADE design of
//             that kind (frontend presets.js presetFor(kind)), the same look as Cards & certificates
const modeOf = (row, t) => (t ? 'template' : row && row.template_id == null ? 'builtin' : 'default');
const listUses = async (campusId) => {
  const rows = await CardTemplateUse.findAll({
    where: { campus_id: campusId },
    include: [{ model: CardTemplate, as: 'template', attributes: ['id', 'name', 'is_archived'] }],
  });
  return {
    uses: PRINTOUT_KINDS.map((purpose) => {
      const r = rows.find((x) => x.purpose === purpose);
      const t = r?.template && !r.template.is_archived ? r.template : null;
      return { purpose, mode: modeOf(r, t), templateId: t?.id ?? null, templateName: t?.name ?? null };
    }),
  };
};

// templateId: a design id | 'builtin' (the old layout) | null (the ready-made default: row removed)
const setUse = async (campusId, userId, purpose, templateId) => {
  if (!PRINTOUT_KINDS.includes(purpose)) throw new ApiError(422, 'Unknown printout');
  if (templateId == null) {
    await CardTemplateUse.destroy({ where: { campus_id: campusId, purpose } });
    return listUses(campusId);
  }
  if (templateId === 'builtin') templateId = null;
  if (templateId) {
    const t = await findTemplate(campusId, templateId);
    if (t.kind !== purpose) throw new ApiError(422, 'This design is for another printout');
    if (t.is_archived) throw new ApiError(422, 'This design is put away: bring it back first');
  }
  const [row] = await CardTemplateUse.findOrCreate({
    where: { campus_id: campusId, purpose },
    defaults: { campus_id: campusId, purpose, template_id: templateId || null, updated_by: userId },
  });
  await row.update({ template_id: templateId || null, updated_by: userId });
  return listUses(campusId);
};

// What a printout prints with (any signed-in user: students print their own admit card):
// the chosen design (null = built-in) + the campus's school / letterhead details.
const printDesign = async (campusId, purpose) => {
  if (!PRINTOUT_KINDS.includes(purpose)) throw new ApiError(422, 'Unknown printout');
  const [row, common, signs] = await Promise.all([
    CardTemplateUse.findOne({
      where: { campus_id: campusId, purpose },
      include: [{ model: CardTemplate, as: 'template', attributes: ['id', 'name', 'kind', 'design', 'is_archived'] }],
    }),
    commonData(campusId, await activeSession().catch(() => null)),
    // Digital signing (step 66): the saved signatures + stamp of the exam office / fee papers
    // (DMCs and certificates bring their own lines)
    signatures().printoutSigns(campusId, purpose),
  ]);
  const t = row?.template && !row.template.is_archived && row.template.kind === purpose ? row.template : null;
  // design null + mode 'default' = the ready-made design (the frontend has them)
  return { purpose, mode: modeOf(row, t), templateId: t?.id ?? null, templateName: t?.name ?? null, design: t?.design ?? null, common: { ...common, ...signs } };
};

// ── Issues ───────────────────────────────────────────────────────────────────
// 10 letters / digits, no look-alikes (0 O 1 I L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => {
  const bytes = crypto.randomBytes(10);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
};
const freshCodes = async (n, transaction) => {
  const codes = new Set();
  while (codes.size < n) {
    const batch = [];
    while (batch.length + codes.size < n) batch.push(newCode());
    const taken = await CardIssueItem.findAll({ where: { code: batch }, attributes: ['code'], transaction });
    const takenSet = new Set(taken.map((t) => t.code));
    for (const c of batch) if (!takenSet.has(c)) codes.add(c);
  }
  return [...codes];
};

const stripSort = ({ _sort, _ctx, _left, ...rest }) => rest; // eslint-disable-line no-unused-vars

const issueDto = (i, counts) => ({
  id: i.id,
  campusId: i.campus_id,
  templateId: i.template_id,
  templateName: i.template?.name ?? null,
  title: i.title,
  kind: i.kind,
  audience: i.audience,
  issueDate: day(i.issue_date),
  validUntil: day(i.valid_until),
  status: i.status,
  issuedBy: userName(i.issuer),
  issuedAt: i.createdAt,
  withdrawnAt: i.withdrawn_at,
  withdrawnReason: i.withdrawn_reason,
  ...(counts ?? {}),
});

const itemDto = (it) => ({
  id: it.id,
  personId: it.student_id ?? it.staff_id,
  code: it.code,
  extraText: it.extra_text ?? '',
  data: it.data ?? {},
  status: it.status,
  withdrawnAt: it.withdrawn_at,
  withdrawnReason: it.withdrawn_reason,
});

const findIssue = async (campusId, id, transaction) => {
  const issue = await CardIssue.findOne({
    where: { id, campus_id: campusId },
    include: [
      { model: CardTemplate, as: 'template', attributes: ['id', 'name', 'is_archived'] },
      { model: User, as: 'issuer', attributes: ['id', 'first_name', 'last_name'] },
    ],
    transaction,
  });
  if (!issue) throw new ApiError(404, 'Issue not found');
  return issue;
};

// people: [{ id, extraText }] of one kind (audience). Each must be at the campus (enrolled this
// session / posted) or the whole issue is refused with the names that are not.
// A certificate (SLC, character, bonafide…) never expires: it gets no "valid until" (Dec 2026, client).
const NO_VALIDITY = ['certificate'];

// Why the chosen students cannot get it (422 naming them): not at this campus, or the wrong
// certificate (a passed-out student gets the character certificate, a leaver the SLC).
const refuseMissing = async (campusId, ids, { slc, character }) => {
  if (!slc && !character) throw new ApiError(422, `${ids.length} of the chosen people are not at this campus this session`);
  const rows = await Enrollment.findAll({
    where: { campus_id: campusId, student_id: ids },
    attributes: ['student_id', 'status', 'left_on', 'id'],
    include: [{ model: Student, as: 'student', attributes: ['id', 'full_name', 'gender'] }],
    order: [['left_on', 'DESC'], ['id', 'DESC']],
  });
  const latest = new Map();
  for (const e of rows) if (!latest.has(e.student_id)) latest.set(e.student_id, e);
  const name = (id) => latest.get(id)?.student?.full_name ?? `student ${id}`;
  if (slc) {
    const passed = ids.filter((id) => latest.get(id)?.status === 'passed_out');
    if (passed.length) {
      throw new ApiError(422, `${passed.map(name).join(', ')} passed out (completed the last class): give the character certificate, not a leaving certificate`);
    }
  }
  if (character) {
    throw new ApiError(422, `Only students who passed out (promoted from the last class) get a character certificate: ${ids.map(name).join(', ')} did not. A student who left gets the leaving certificate (SLC).`);
  }
  throw new ApiError(422, `${ids.length} of the chosen people are not at this campus`);
};

const createIssue = async (campusId, userId, { templateId, title, audience, issueDate, validUntil: askedUntil, people }) => {
  const template = await findTemplate(campusId, templateId);
  const validUntil = NO_VALIDITY.includes(template.kind) ? null : askedUntil;
  if (template.is_archived) throw new ApiError(422, 'This template is archived: restore it first');
  if (PRINTOUT_KINDS.includes(template.kind)) throw new ApiError(422, 'This is a printout design: choose it in the Printouts tab, it is printed from its own page');
  if (DOCUMENT_KINDS.includes(template.kind)) throw new ApiError(422, 'This is one of the school\'s documents: print it from the Printouts tab');
  if (template.audience !== 'any' && template.audience !== audience) {
    throw new ApiError(422, `This template is for ${template.audience === 'staff' ? 'staff' : 'students'}`);
  }
  if (!people?.length) throw new ApiError(422, 'Choose who gets it');
  const ids = [...new Set(people.map((p) => Number(p.id)))];
  if (ids.length !== people.length) throw new ApiError(422, 'Someone is in the list twice');
  if (validUntil && issueDate && validUntil < issueDate) throw new ApiError(422, '"Valid until" cannot be before the issue date');
  const finalTitle = (title || template.name || '').trim();
  const slc = audience === 'student' && isLeavingCert(template, finalTitle);
  const character = audience === 'student' && isCharacterCert(template, finalTitle);
  // a leaving certificate may go to a student who already left this campus; a character
  // certificate only to a student who passed out here
  const { session, map } = await peopleData(campusId, audience, ids, whoGets(template, finalTitle, audience));
  const missing = ids.filter((id) => !map.has(id));
  if (missing.length) await refuseMissing(campusId, missing, { slc, character });
  // date of leaving on the certificate: the day marked "Left school", else the issue date
  if (slc) {
    const on = issueDate || today();
    for (const id of ids) {
      const d = map.get(id);
      if (!d.leaving_date) map.set(id, { ...d, leaving_date: shortDate(on), leaving_date_long: longDate(on) });
    }
  }
  const extra = new Map(people.map((p) => [Number(p.id), String(p.extraText ?? '').trim().slice(0, 300) || null]));
  const order = [...ids].sort((a, b) => String(map.get(a)._sort).localeCompare(String(map.get(b)._sort)));
  // never a second copy while the first is in force (withdraw it first, or wait until it expires)
  if (!validUntil || validUntil >= today()) {
    await assertNoLiveCopy({
      audience, kind: template.kind, templateId: template.id,
      people: order.map((pid) => ({ id: pid, extraText: extra.get(pid) })), names: (pid) => map.get(pid).name,
    });
  }
  // school leaving certificate = the student's accounts are closed: the fee account closed by the
  // accounts office (Fees → Clearance), library clearance (no book out, no unpaid library fine) and
  // the discipline account closed by the Chief Proctor (Discipline → Clearance). The character
  // certificate of a passed-out student needs the same clearance (client, Jan 2027).
  if (slc || character) {
    const { clearanceOf } = require('../../library/services/library.service');
    const { closedStudentIds, owedOf } = require('../../fees/services/feeClearance.service');
    const discipline = require('../../discipline/services/discipline.service');
    const feeClosed = await closedStudentIds(order);
    const disciplineClosed = await discipline.closedStudentIds(order); // null = before step 62
    const blocked = [];
    for (const pid of order) {
      const c = await clearanceOf(pid);
      // checked again now: a challan made after the account was closed must still be paid
      const owed = feeClosed.has(pid) ? (await owedOf(pid)).owed : 0;
      const why = [
        feeClosed.has(pid) ? null : 'fee account not closed by the accounts office',
        owed > 0 ? `Rs ${owed} fee owed` : null,
        c.books ? `${c.books} library book(s) not returned` : null,
        c.fines ? `library fine Rs ${c.fines} unpaid` : null,
        disciplineClosed && !disciplineClosed.has(pid) ? 'discipline account not closed by the Chief Proctor' : null,
      ].filter(Boolean);
      if (why.length) blocked.push(`${map.get(pid).name}: ${why.join(', ')}`);
    }
    if (blocked.length) throw new ApiError(409, `No clearance, so no ${character ? 'character' : 'leaving'} certificate: ${blocked.join('; ')}`);
  }

  const id = await sequelize.transaction(async (transaction) => {
    const issue = await CardIssue.create({
      campus_id: campusId,
      session_id: session.id,
      template_id: template.id,
      title: (title || template.name).trim().slice(0, 150),
      kind: template.kind,
      audience,
      design: template.design,
      issue_date: issueDate || today(),
      valid_until: validUntil || null,
      issued_by: userId,
    }, { transaction });
    const codes = await freshCodes(order.length, transaction);
    await CardIssueItem.bulkCreate(order.map((pid, i) => ({
      issue_id: issue.id,
      student_id: audience === 'student' ? pid : null,
      staff_id: audience === 'staff' ? pid : null,
      code: codes[i],
      extra_text: extra.get(pid),
      data: stripSort(map.get(pid)),
    })), { transaction });
    // an SLC to a student still studying here: the enrollment becomes "Left school" (the records
    // then tag them "Took SLC"); a student who already left keeps their status
    if (slc) {
      for (const [i, pid] of order.entries()) {
        await Enrollment.update({
          status: 'withdrawn', left_on: issue.issue_date,
          status_reason: `School leaving certificate issued (${codes[i]})`,
          status_changed_by: userId, status_changed_at: new Date(),
        }, { where: { campus_id: campusId, student_id: pid, status: 'active' }, transaction });
      }
    }
    return issue.id;
  });
  return getIssue(campusId, id);
};

const listIssues = async (campusId) => {
  const issues = await CardIssue.findAll({
    where: { campus_id: campusId },
    include: [
      { model: CardTemplate, as: 'template', attributes: ['id', 'name'] },
      { model: User, as: 'issuer', attributes: ['id', 'first_name', 'last_name'] },
    ],
    order: [['issue_date', 'DESC'], ['id', 'DESC']],
  });
  const counts = issues.length ? await CardIssueItem.findAll({
    where: { issue_id: issues.map((i) => i.id) },
    attributes: ['issue_id', 'status', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
    group: ['issue_id', 'status'],
    raw: true,
  }) : [];
  const by = new Map();
  for (const c of counts) {
    const cur = by.get(c.issue_id) ?? { people: 0, withdrawn: 0 };
    cur.people += Number(c.n);
    if (c.status === 'withdrawn') cur.withdrawn += Number(c.n);
    by.set(c.issue_id, cur);
  }
  return { issues: issues.map((i) => issueDto(i, by.get(i.id) ?? { people: 0, withdrawn: 0 })) };
};

const getIssue = async (campusId, id) => {
  const issue = await findIssue(campusId, id);
  const items = await CardIssueItem.findAll({ where: { issue_id: issue.id }, order: [['id', 'ASC']] });
  return {
    issue: { ...issueDto(issue, { people: items.length, withdrawn: items.filter((i) => i.status === 'withdrawn').length }), design: issue.design },
    items: items.map(itemDto),
  };
};

const updateIssue = async (campusId, id, { title, validUntil }, userId = null) => {
  const issue = await findIssue(campusId, id);
  const patch = {};
  if (title !== undefined) patch.title = title.trim().slice(0, 150);
  if (validUntil !== undefined && NO_VALIDITY.includes(issue.kind)) {
    if (validUntil) throw new ApiError(422, 'A certificate has no "valid until": it never expires');
  } else if (validUntil !== undefined) {
    if (validUntil && validUntil < day(issue.issue_date)) throw new ApiError(422, '"Valid until" cannot be before the issue date');
    patch.valid_until = validUntil || null;
    // an expired issue brought back into force: nobody in it may have got the same card since
    const comesBack = issue.status === 'issued' && !isLiveIssue(issue) && (!patch.valid_until || patch.valid_until >= today());
    if (comesBack) {
      const items = await CardIssueItem.findAll({ where: { issue_id: issue.id, status: 'issued' } });
      await assertNoLiveCopy({
        audience: issue.audience, kind: issue.kind, templateId: issue.template_id, exceptIssueId: issue.id,
        people: items.map((it) => ({ id: it.student_id ?? it.staff_id, extraText: it.extra_text, name: it.data?.name })),
        names: (pid) => items.find((it) => (it.student_id ?? it.staff_id) === pid)?.data?.name ?? 'Someone',
      });
    }
  }
  const changed = patch.title !== undefined && patch.title !== issue.title;
  await sequelize.transaction(async (transaction) => {
    await issue.update(patch, { transaction });
    if (changed) await signatures().voidIssueSignatures(issue.id, 'The title was changed after signing', userId, transaction);
  });
  return getIssue(campusId, id);
};

const withdrawIssue = async (campusId, id, userId, reason) => {
  const issue = await findIssue(campusId, id);
  if (issue.status === 'withdrawn') throw new ApiError(409, 'Already withdrawn');
  await sequelize.transaction(async (transaction) => {
    await issue.update({ status: 'withdrawn', withdrawn_at: new Date(), withdrawn_by: userId, withdrawn_reason: reason?.trim() || null }, { transaction });
    await signatures().voidIssueSignatures(issue.id, 'Withdrawn', userId, transaction);
  });
  return getIssue(campusId, id);
};

// one person's card: withdraw / give back, or change their own line
const updateItem = async (campusId, issueId, itemId, { status, reason, extraText }, userId = null) => {
  const issue = await findIssue(campusId, issueId);
  const item = await CardIssueItem.findOne({ where: { id: itemId, issue_id: issue.id } });
  if (!item) throw new ApiError(404, 'Card not found');
  const patch = {};
  if (extraText !== undefined) patch.extra_text = String(extraText ?? '').trim().slice(0, 300) || null;
  if (status === 'withdrawn' && item.status !== 'withdrawn') Object.assign(patch, { status: 'withdrawn', withdrawn_at: new Date(), withdrawn_reason: reason?.trim() || null });
  if (status === 'issued' && item.status !== 'issued') {
    if (issue.status === 'withdrawn') throw new ApiError(409, 'The whole issue is withdrawn');
    // giving a card back = it is in force again: not while the person has another copy in force
    if (isLiveIssue(issue)) {
      await assertNoLiveCopy({
        audience: issue.audience, kind: issue.kind, templateId: issue.template_id, exceptItemId: item.id,
        people: [{ id: item.student_id ?? item.staff_id, extraText: extraText !== undefined ? extraText : item.extra_text }],
        names: () => item.data?.name ?? 'This person',
      });
    }
    Object.assign(patch, { status: 'issued', withdrawn_at: null, withdrawn_reason: null });
  }
  const lineChanged = patch.extra_text !== undefined && patch.extra_text !== (item.extra_text ?? null);
  await sequelize.transaction(async (transaction) => {
    await item.update(patch, { transaction });
    // the printed text changed: the signatures of the issue no longer cover it
    if (lineChanged) await signatures().voidIssueSignatures(issue.id, "A certificate's own line was changed after signing", userId, transaction);
  });
  return itemDto(item);
};

// Re-issue: the template's CURRENT design and everyone's CURRENT details (photo, class …).
// Card numbers stay the same, so printed QR codes keep working.
const reissue = async (campusId, id, userId) => {
  const issue = await findIssue(campusId, id);
  if (issue.status === 'withdrawn') throw new ApiError(409, 'This issue is withdrawn');
  const template = issue.template_id ? await CardTemplate.findByPk(issue.template_id) : null;
  if (!template) throw new ApiError(409, 'The template of this issue no longer exists');
  const items = await CardIssueItem.findAll({ where: { issue_id: issue.id } });
  const ids = items.map((i) => i.student_id ?? i.staff_id);
  const { map } = await peopleData(campusId, issue.audience, ids, whoGets(template, issue.title, issue.audience));
  let refreshed = 0;
  await sequelize.transaction(async (transaction) => {
    await issue.update({ design: template.design }, { transaction });
    for (const it of items) {
      const d = map.get(it.student_id ?? it.staff_id);
      if (!d) continue; // left the campus: keeps the details it was issued with
      await it.update({ data: stripSort(d) }, { transaction });
      refreshed += 1;
    }
    await signatures().voidIssueSignatures(issue.id, 'Re-issued with the current design and details', userId, transaction);
  });
  return { ...(await getIssue(campusId, id)), refreshed, kept: items.length - refreshed };
};

// ── The person's own cards ───────────────────────────────────────────────────
// what a card holder needs to print their own signed certificate (no "who may sign" details)
const publicSigning = (st) => (st ? {
  complete: st.complete,
  slots: st.slots.map((x) => ({ slot: x.slot, title: x.title, signed: x.signed ? { name: x.signed.name, at: x.signed.at, image: x.signed.image, stamp: x.signed.stamp } : null })),
} : null);
const myCards = async (userId) => {
  const [students, staff] = await Promise.all([
    Student.findAll({ where: { user_id: userId }, attributes: ['id'] }),
    Staff.findAll({ where: { user_id: userId }, attributes: ['id'] }),
  ]);
  const or = [];
  if (students.length) or.push({ student_id: students.map((s) => s.id) });
  if (staff.length) or.push({ staff_id: staff.map((s) => s.id) });
  if (!or.length) return { cards: [] };
  const items = await CardIssueItem.findAll({
    where: { [Op.or]: or, status: 'issued' },
    include: [{
      model: CardIssue, as: 'issue', required: true, where: { status: 'issued' },
      include: [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }],
    }],
    order: [[{ model: CardIssue, as: 'issue' }, 'issue_date', 'DESC'], ['id', 'DESC']],
  });
  // certificates: their signatures (pictures printed on the lines, the QR only once fully signed).
  // A certificate reaches the person only once it is signed (step 54); other cards right away.
  const issues = [...new Map(items.map((it) => [it.issue.id, it.issue])).values()];
  const signedIds = await signatures().issuesSigned(issues);
  const signing = new Map();
  for (const issue of issues) {
    signing.set(issue.id, await signatures().issueSigning(issue.campus_id, issue));
  }
  const shown = items.filter((it) => !signatures().SIGNED_KINDS.includes(it.issue.kind) || signedIds.has(it.issue.id));
  return {
    cards: shown.map((it) => ({
      ...itemDto(it),
      issue: { ...issueDto(it.issue), campusName: it.issue.campus?.name ?? null, design: it.issue.design, signing: publicSigning(signing.get(it.issue.id)) },
    })),
  };
};

// ── Public check (QR code) ───────────────────────────────────────────────────
// Says whether a card number is genuine and valid today. Shows only what is printed on the card's
// front anyway (name, class / role, photo, title, dates), never date of birth, address or phones.
const verify = async (code) => {
  const item = await CardIssueItem.findOne({
    where: { code: String(code ?? '').toUpperCase().slice(0, 16) },
    include: [{ model: CardIssue, as: 'issue', include: [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }] }],
  });
  if (!item) {
    // a signed DMC's check number
    const dmc = await signatures().verifyDmc(String(code ?? '').toUpperCase().slice(0, 16));
    if (!dmc) throw new ApiError(404, 'No card, certificate or DMC has this number');
    const g = await WebsiteContent.findOne({ where: { section: 'general' } });
    return { ...dmc, schoolName: merge('general', g?.data).schoolName };
  }
  const i = item.issue;
  const general = await WebsiteContent.findOne({ where: { section: 'general' } });
  const d = item.data ?? {};
  let state = 'valid';
  if (i.status === 'withdrawn' || item.status === 'withdrawn') state = 'withdrawn';
  else if (i.valid_until && day(i.valid_until) < today()) state = 'expired';
  // a certificate is valid only while it is signed (step 52)
  const check = await signatures().certificateCheck(i);
  if (check && state === 'valid' && !check.complete) state = 'unsigned';
  return {
    type: 'card',
    state,
    signedBy: check?.signedBy ?? null,
    code: item.code,
    title: i.title,
    kind: i.kind,
    audience: i.audience,
    name: d.name ?? '',
    detail: i.audience === 'staff' ? d.role ?? '' : d.class ?? '',
    photoUrl: d.photo || null,
    campusName: i.campus?.name ?? '',
    schoolName: merge('general', general?.data).schoolName,
    issueDate: day(i.issue_date),
    validUntil: day(i.valid_until),
  };
};

module.exports = {
  listTemplates, getTemplate, createTemplate, updateTemplate, uploadAsset,
  listPeople, personPreview, campusSample,
  listUses, setUse, printDesign, documentPrint,
  createIssue, listIssues, getIssue, updateIssue, withdrawIssue, updateItem, reissue,
  myCards, verify, activeSession,
};
