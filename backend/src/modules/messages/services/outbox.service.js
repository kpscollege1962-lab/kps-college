const { Op } = require('sequelize');
const { sequelize, Message, MessageSetting, Campus, WebsiteContent, User } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');
const { addDays, OPEN } = require('../../fees/utils/feeMath');
const { KINDS, KIND, DEFAULT_GREETING, DEFAULT_SIGNATURE } = require('../utils/kinds');
const { fill, unknownFields } = require('../utils/text');
const { waPhone, phoneProblem, showPhone, goodEmail } = require('../utils/phone');
const { guardiansOf, staffOf } = require('./people.service');

// The messages (step 75): settings, preparing them (`make`), taking back what is no longer true
// (`drop`, `tidy`), and the lists of the Messages page. Emails are sent by sender.service.

const TEST_EMAILS = 3; // test mode: so many emails of one batch go to the test address, not all
const DROPPED = 'Not needed: ';
const cut = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, n - 1)}…` : String(s ?? ''));

// ── Ready? (the tables of step 75 are there) ─────────────────────────────────────
const noTable = (err) => err?.original?.code === 'ER_NO_SUCH_TABLE' || err?.parent?.code === 'ER_NO_SUCH_TABLE';
let ready = false;
const isReady = async () => {
  if (ready) return true;
  try { await MessageSetting.count(); ready = true; } catch (err) { if (!noTable(err)) throw err; }
  return ready;
};

// ── Settings ─────────────────────────────────────────────────────────────────────
const DEFAULT_KIND = (k) => ({
  on: true, whatsapp: true, email: true, subject: k.subject, text: k.text, ...(k.days ? { days: k.days.default } : {}),
});
const readSettings = async () => {
  const row = await MessageSetting.findByPk('main');
  const v = row?.value ?? {};
  return {
    testMode: v.testMode !== false, // on until the office switches it off
    testPhone: v.testPhone ?? '',
    testEmail: v.testEmail ?? '',
    greeting: v.greeting ?? DEFAULT_GREETING,
    signature: v.signature ?? DEFAULT_SIGNATURE,
    kinds: Object.fromEntries(KINDS.map((k) => [k.key, { ...DEFAULT_KIND(k), ...(v.kinds?.[k.key] ?? {}) }])),
  };
};

const checkWording = (text, kindKey, what) => {
  const bad = unknownFields(text, kindKey);
  if (bad.length) throw new ApiError(422, `${what}: there is no detail {${bad[0]}}. Choose one of the buttons under the wording.`);
};

const saveSettings = async ({ data, userId }) => {
  const old = await readSettings();
  const next = { ...old, kinds: { ...old.kinds } };
  for (const f of ['greeting', 'signature']) {
    if (data[f] === undefined) continue;
    next[f] = String(data[f] ?? '').trim().slice(0, 500);
    checkWording(next[f], null, f === 'greeting' ? 'First line' : 'Last lines');
  }
  if (data.testPhone !== undefined) {
    const typed = String(data.testPhone ?? '').trim();
    if (typed && !waPhone(typed)) throw new ApiError(422, `Test number: ${phoneProblem(typed)}`);
    next.testPhone = waPhone(typed) ?? '';
  }
  if (data.testEmail !== undefined) {
    const typed = String(data.testEmail ?? '').trim();
    if (typed && !goodEmail(typed)) throw new ApiError(422, 'The test email is not a correct address');
    next.testEmail = goodEmail(typed) ?? '';
  }
  if (data.testMode !== undefined) next.testMode = Boolean(data.testMode);
  for (const [key, k] of Object.entries(data.kinds ?? {})) {
    if (!KIND[key]) throw new ApiError(422, 'Unknown message');
    const cur = { ...next.kinds[key] };
    for (const f of ['on', 'whatsapp', 'email']) if (k[f] !== undefined) cur[f] = Boolean(k[f]);
    if (k.text !== undefined) {
      cur.text = String(k.text ?? '').trim().slice(0, 1500) || KIND[key].text; // emptied = the ready wording
      checkWording(cur.text, key, KIND[key].label);
    }
    if (k.subject !== undefined) {
      cur.subject = String(k.subject ?? '').replace(/\s+/g, ' ').trim().slice(0, 150) || KIND[key].subject;
      checkWording(cur.subject, key, KIND[key].label);
    }
    if (k.days !== undefined && KIND[key].days) {
      const { min, max, label } = KIND[key].days;
      const n = Number(k.days);
      if (!Number.isInteger(n) || n < min || n > max) throw new ApiError(422, `${KIND[key].label}: "${label}" is a number from ${min} to ${max}`);
      cur.days = n;
    }
    next.kinds[key] = cur;
  }
  // only what differs from the ready wording is stored, so a better default reaches everybody
  const kinds = {};
  for (const k of KINDS) {
    const d = DEFAULT_KIND(k);
    const mine = Object.fromEntries(Object.entries(next.kinds[k.key]).filter(([f, v]) => v !== d[f]));
    if (Object.keys(mine).length) kinds[k.key] = mine;
  }
  const value = { testMode: next.testMode, testPhone: next.testPhone, testEmail: next.testEmail, greeting: next.greeting, signature: next.signature, kinds };
  await sequelize.transaction(async (transaction) => {
    const row = await MessageSetting.findByPk('main', { transaction, lock: transaction.LOCK.UPDATE });
    if (row) await row.update({ value, updated_by: userId }, { transaction });
    else await MessageSetting.create({ name: 'main', value, updated_by: userId }, { transaction });
    // what was prepared while testing never goes to a parent later (and the other way round)
    if (old.testMode !== next.testMode) {
      await Message.update({ status: 'skipped', note: next.testMode ? `${DROPPED}test mode was switched on` : `${DROPPED}made while testing` },
        { where: { status: 'waiting', is_test: old.testMode }, transaction });
    }
  });
  return readSettings();
};

// ── School and campus names for the first / last lines ───────────────────────────
let names = { at: 0, school: '', campuses: new Map() };
const loadNames = async () => {
  if (Date.now() - names.at < 60000) return names;
  const [g, campuses] = await Promise.all([
    WebsiteContent.findOne({ where: { section: 'general' } }).catch(() => null),
    Campus.findAll({ attributes: ['id', 'name'] }),
  ]);
  names = { at: Date.now(), school: g?.data?.schoolName || 'Khyber Public School And College', campuses: new Map(campuses.map((c) => [c.id, c.name])) };
  return names;
};
const commonOf = async (campusId) => {
  const n = await loadNames();
  return { school: n.school, campus: n.campuses.get(campusId) ?? '' };
};
// the whole message as the parent reads it: first line, the text(s), last lines
const wrap = (settings, common, bodies) => [fill(settings.greeting, common), bodies.join('\n\n'), fill(settings.signature, common)]
  .filter(Boolean).join('\n\n');

// ── Prepare messages ─────────────────────────────────────────────────────────────
// people: [{ audience, campusId, studentId | staffId | applicantId, name, phone, email, about, data,
//            ref, source, sourceId, notBefore?, keepUntil? }]. Returns how many were prepared.
const make = async (kindKey, people) => {
  if (!people.length || !(await isReady())) return 0;
  const kind = KIND[kindKey];
  const settings = await readSettings();
  const set = settings.kinds[kindKey];
  if (!set.on || (!set.whatsapp && !set.email)) return 0;
  const today = localToday();
  const rows = [];
  let emails = 0;
  for (const p of people) {
    const data = { ...(await commonOf(p.campusId)), ...p.data };
    const body = fill(set.text, data);
    if (!body) continue;
    const from = p.notBefore && p.notBefore > today ? p.notBefore : null;
    const base = {
      kind: kindKey, campus_id: p.campusId ?? null, audience: p.audience,
      student_id: p.studentId ?? null, staff_id: p.staffId ?? null, applicant_id: p.applicantId ?? null,
      to_name: cut(p.name, 160) || null, about: cut(p.about, 200) || null,
      subject: cut(fill(set.subject, data).replace(/\n/g, ' '), 200), body: cut(body, 6000),
      source: p.source ?? null, source_id: p.sourceId ?? null, ref: cut(p.ref, 150), is_test: settings.testMode,
      not_before: from, expires_on: p.keepUntil ?? addDays(from ?? today, kind.keepDays),
    };
    const email = goodEmail(p.email);
    if (set.whatsapp) {
      const phone = waPhone(p.phone);
      if (phone) rows.push({ ...base, channel: 'whatsapp', address: phone, status: 'waiting' });
      // nobody can be reached at all: kept in the history, so the office sees who was not told
      else if (!(set.email && email)) rows.push({ ...base, channel: 'whatsapp', address: cut(p.phone, 190) || null, status: 'failed', note: phoneProblem(p.phone) });
    }
    if (set.email && email) {
      emails += 1;
      const many = settings.testMode && emails > TEST_EMAILS;
      rows.push({ ...base, channel: 'email', address: email, status: many ? 'skipped' : 'waiting', note: many ? `Test mode: only the first ${TEST_EMAILS} emails of a batch are sent` : null });
    }
  }
  if (!rows.length) return 0;
  const keyOf = (r) => `${r.ref}|${r.channel}`.toLowerCase();
  const known = new Map((await Message.findAll({ where: { ref: [...new Set(rows.map((r) => r.ref))], is_test: settings.testMode } })).map((r) => [keyOf(r), r]));
  // said before in other words (a changed date sheet, a new amount) and not sent yet: the new one
  // takes its place
  const first = rows[0];
  if (first.source) {
    const who = (r) => `${r.channel}|${r.student_id ?? ''}|${r.staff_id ?? ''}|${r.applicant_id ?? ''}|${r.source_id ?? ''}`;
    const mine = new Map(rows.map((r) => [who(r), r.ref]));
    const older = await Message.findAll({
      where: { kind: kindKey, source: first.source, source_id: [...new Set(rows.map((r) => r.source_id))], status: 'waiting' },
      attributes: ['id', 'channel', 'student_id', 'staff_id', 'applicant_id', 'source_id', 'ref'],
    });
    const gone = older.filter((o) => mine.has(who(o)) && mine.get(who(o)).toLowerCase() !== o.ref.toLowerCase()).map((o) => o.id);
    if (gone.length) await Message.update({ status: 'skipped', note: `${DROPPED}a newer one was prepared` }, { where: { id: gone, status: 'waiting' } });
  }
  const fresh = [];
  let again = 0;
  for (const r of rows) {
    const old = known.get(keyOf(r));
    if (!old) { fresh.push(r); continue; }
    // taken back before it was sent (marked present by mistake, then absent again): it is true again
    if (old.status === 'skipped' && String(old.note ?? '').startsWith(DROPPED) && r.status === 'waiting') {
      await old.update({ ...r, note: null, tries: 0 });
      again += 1;
    }
  }
  for (let i = 0; i < fresh.length; i += 500) await Message.bulkCreate(fresh.slice(i, i + 500), { ignoreDuplicates: true });
  return fresh.length + again;
};

// Messages still waiting that are no longer true (paid, marked present, results taken back).
const drop = async (where, why) => {
  if (!(await isReady())) return 0;
  const [n] = await Message.update({ status: 'skipped', note: `${DROPPED}${why}` }, { where: { ...where, status: 'waiting' } });
  return n;
};

// Before a list is shown or an email goes out: what nobody sent in time, what is paid or returned.
let tidied = 0;
const tidy = async (force = false) => {
  if (!force && Date.now() - tidied < 5000) return;
  tidied = Date.now();
  const today = localToday();
  await Message.update({ status: 'skipped', note: 'Not sent in time' }, { where: { status: 'waiting', expires_on: { [Op.lt]: today } } });
  await sequelize.query(
    `UPDATE messages m JOIN fee_challans c ON c.id = m.source_id SET m.status = 'skipped', m.note = ?, m.updated_at = NOW()
     WHERE m.status = 'waiting' AND m.source = 'challan' AND c.status NOT IN (?)`,
    { replacements: [`${DROPPED}the challan is paid or was replaced`, OPEN] },
  );
  await sequelize.query(
    `UPDATE messages m JOIN library_loans l ON l.id = m.source_id SET m.status = 'skipped', m.note = ?, m.updated_at = NOW()
     WHERE m.status = 'waiting' AND m.source = 'loan' AND l.returned_on IS NOT NULL`,
    { replacements: [`${DROPPED}the book is back`] },
  );
  // an email whose program stopped half way
  await Message.update({ status: 'waiting' }, { where: { status: 'sending', updated_at: { [Op.lt]: new Date(Date.now() - 10 * 60000) } } });
};

// ── The lists of the Messages page ───────────────────────────────────────────────
// What this account may see: staff messages need `read Staff`, salary ones `read Payroll`, new
// accounts `read User` (the PRO works with the parents' messages only).
const visible = (ability, campusId) => {
  const hidden = KINDS.filter((k) => k.secret && !ability.can('read', k.secret)).map((k) => k.key);
  return {
    ...(campusId ? { campus_id: campusId } : {}),
    ...(hidden.length ? { kind: { [Op.notIn]: hidden } } : {}),
    ...(ability.can('read', 'Staff') ? {} : { audience: { [Op.ne]: 'staff' } }),
  };
};
const both = (...w) => ({ [Op.and]: w });
const label = (k) => KIND[k]?.label ?? k;

const summary = async ({ campusId, ability }) => {
  if (!(await isReady())) return { ready: false };
  await tidy();
  const { emailState } = require('./sender.service');
  const settings = await readSettings();
  const mine = visible(ability, campusId);
  const today = localToday();
  const due = { [Op.or]: [{ not_before: null }, { not_before: { [Op.lte]: today } }] };
  const [toSend, emails, failed] = await Promise.all([
    Message.count({ where: both(mine, due, { channel: 'whatsapp', status: 'waiting' }) }),
    Message.count({ where: both(mine, due, { channel: 'email', status: 'waiting' }) }),
    Message.count({ where: both(mine, { status: 'failed', updated_at: { [Op.gte]: new Date(Date.now() - 7 * 86400000) } }) }),
  ]);
  return {
    ready: true, toSend, emailsWaiting: emails, failedThisWeek: failed,
    testMode: settings.testMode, testPhone: settings.testPhone ? showPhone(settings.testPhone) : '', testEmail: settings.testEmail,
    email: emailState(),
  };
};

// WhatsApp messages waiting for the office, ONE line per number: a parent with three children gets
// one WhatsApp message with all three.
const toSend = async ({ campusId, kind, ability }) => {
  if (!(await isReady())) return { groups: [], counts: [] };
  await tidy();
  const settings = await readSettings();
  const today = localToday();
  const rows = await Message.findAll({
    where: both(visible(ability, campusId), { channel: 'whatsapp', status: 'waiting' }, { [Op.or]: [{ not_before: null }, { not_before: { [Op.lte]: today } }] }),
    order: [['expires_on', 'ASC'], ['id', 'ASC']], limit: 3000,
  });
  const counts = KINDS.map((k) => ({ kind: k.key, label: k.label, count: rows.filter((r) => r.kind === k.key).length })).filter((c) => c.count);
  const groups = new Map();
  for (const r of rows) {
    if (kind && r.kind !== kind) continue;
    const key = `${r.address}|${r.campus_id ?? ''}`;
    if (!groups.has(key)) groups.set(key, { key, phone: r.address, name: r.to_name, campusId: r.campus_id, items: [] });
    groups.get(key).items.push(r);
  }
  const { campuses } = await loadNames();
  const out = [];
  for (const g of groups.values()) {
    const text = wrap(settings, await commonOf(g.campusId), [...new Set(g.items.map((i) => i.body))]);
    out.push({
      key: g.key, ids: g.items.map((i) => i.id), name: g.name, phone: showPhone(g.phone), campusName: campuses.get(g.campusId) ?? null,
      // test mode: WhatsApp opens the TEST number, with the real person in the first line
      to: settings.testMode ? settings.testPhone || null : g.phone,
      text: settings.testMode ? `[TEST: for ${g.name ?? 'parent'}, ${showPhone(g.phone)}]\n\n${text}` : text,
      items: g.items.map((i) => ({ id: i.id, kind: i.kind, label: label(i.kind), about: i.about, body: i.body, at: i.createdAt, lastDay: i.expires_on })),
    });
  }
  return { groups: out, counts, testMode: settings.testMode };
};

const findMine = async ({ ids, campusId, ability }) => Message.findAll({ where: both(visible(ability, campusId), { id: ids }) });

// The office opened WhatsApp with these messages (and pressed Send there).
const markSent = async ({ ids, campusId, ability, userId }) => {
  const rows = await findMine({ ids, campusId, ability });
  if (!rows.length) throw new ApiError(404, 'Message not found');
  const settings = await readSettings();
  const [n] = await Message.update({
    status: 'sent', sent_at: new Date(), sent_by: userId, note: null,
    sent_to: settings.testMode ? settings.testPhone || null : sequelize.col('address'),
  }, { where: { id: rows.map((r) => r.id), channel: 'whatsapp', status: 'waiting' } });
  if (!n) throw new ApiError(409, 'Somebody else has already sent this one');
  return { sent: n };
};
// "I did not press Send": back in the list
const markUnsent = async ({ ids, campusId, ability }) => {
  const rows = (await findMine({ ids, campusId, ability })).filter((r) => r.channel === 'whatsapp' && r.status === 'sent');
  if (!rows.length) throw new ApiError(404, 'Message not found');
  await Message.update({ status: 'waiting', sent_at: null, sent_by: null, sent_to: null, expires_on: sequelize.literal(`GREATEST(COALESCE(expires_on, CURDATE()), '${localToday()}')`) },
    { where: { id: rows.map((r) => r.id) } });
  return { waiting: rows.length };
};
const leaveOut = async ({ ids, campusId, ability, userId }) => {
  const rows = await findMine({ ids, campusId, ability });
  const [n] = await Message.update({ status: 'skipped', note: 'Left out by the office', sent_by: userId }, { where: { id: rows.map((r) => r.id), status: 'waiting' } });
  return { left: n };
};

// Failed or left out: once more, to the number / email the person has NOW (corrected since).
const sendAgain = async ({ ids, campusId, ability }) => {
  const settings = await readSettings();
  const rows = (await findMine({ ids, campusId, ability })).filter((r) => ['failed', 'skipped'].includes(r.status));
  if (!rows.length) throw new ApiError(409, 'Only a message that failed or was left out can be sent again');
  const [parents, staff] = await Promise.all([guardiansOf(rows.map((r) => r.student_id)), staffOf(rows.map((r) => r.staff_id))]);
  let again = 0;
  const problems = [];
  for (const r of rows) {
    if (Boolean(r.is_test) !== settings.testMode) { problems.push(`${r.about ?? r.to_name}: ${r.is_test ? 'made while testing' : 'test mode is on'}`); continue; }
    const p = r.student_id ? parents.get(r.student_id) : r.staff_id ? staff.get(r.staff_id) : null;
    const address = r.channel === 'whatsapp' ? waPhone(p ? p.phone : r.address) : goodEmail(p ? p.email : r.address);
    if (!address) { problems.push(`${r.about ?? r.to_name}: ${r.channel === 'whatsapp' ? phoneProblem(p ? p.phone : r.address) : 'no correct email'}`); continue; }
    await r.update({ status: 'waiting', note: null, tries: 0, address, to_name: p?.name ? cut(p.name, 160) : r.to_name, expires_on: addDays(localToday(), Math.max(KIND[r.kind]?.keepDays ?? 1, 1)) });
    again += 1;
  }
  if (!again) throw new ApiError(409, problems[0]);
  return { again, problems };
};

const PAGE = 100;
const history = async ({ campusId, ability, status, channel, kind, from, to, q, page = 1 }) => {
  if (!(await isReady())) return { rows: [], total: 0, page: 1, pages: 1 };
  await tidy();
  const where = [visible(ability, campusId)];
  if (status) where.push({ status: status === 'waiting' ? ['waiting', 'sending'] : status });
  if (channel) where.push({ channel });
  if (kind) where.push({ kind });
  if (from) where.push({ created_at: { [Op.gte]: new Date(`${from}T00:00`) } });
  if (to) where.push({ created_at: { [Op.lt]: new Date(new Date(`${to}T00:00`).getTime() + 86400000) } });
  if (q) {
    const like = { [Op.like]: `%${q.replace(/[%_\\]/g, '\\$&')}%` };
    const digits = q.replace(/\D/g, '').replace(/^0/, '');
    where.push({ [Op.or]: [{ about: like }, { to_name: like }, { address: like }, { body: like }, ...(digits.length >= 4 ? [{ address: { [Op.like]: `%${digits}%` } }] : [])] });
  }
  const [{ rows, count }, { campuses }] = await Promise.all([
    Message.findAndCountAll({ where: both(...where), order: [['id', 'DESC']], limit: PAGE, offset: (page - 1) * PAGE }),
    loadNames(),
  ]);
  const people = new Map((await User.findAll({ where: { id: [...new Set(rows.map((r) => r.sent_by).filter(Boolean))] }, attributes: ['id', 'first_name', 'last_name', 'username', 'gender'] }))
    .map((u) => [u.id, [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username]));
  const show = (r, v) => (r.channel === 'whatsapp' ? showPhone(waPhone(v)) || v : v);
  return {
    total: count, page, pages: Math.max(1, Math.ceil(count / PAGE)),
    rows: rows.map((r) => ({
      id: r.id, kind: r.kind, label: label(r.kind), channel: r.channel, campusName: campuses.get(r.campus_id) ?? null,
      name: r.to_name, about: r.about, address: show(r, r.address), subject: r.subject, body: r.body,
      test: Boolean(r.is_test), status: r.status, note: r.note, at: r.createdAt, notBefore: r.not_before,
      sentAt: r.sent_at, sentBy: r.sent_by ? people.get(r.sent_by) ?? null : null,
      sentTo: r.sent_to && r.sent_to !== r.address ? show(r, r.sent_to) : null,
    })),
  };
};

const settingsView = async () => {
  const { emailState } = require('./sender.service');
  if (!(await isReady())) return { ready: false };
  const s = await readSettings();
  return {
    ready: true, ...s, testPhone: s.testPhone ? showPhone(s.testPhone) : '', email: emailState(),
    defaults: { greeting: DEFAULT_GREETING, signature: DEFAULT_SIGNATURE },
    kinds: KINDS.map((k) => ({
      key: k.key, group: k.group, label: k.label, to: k.to, when: k.when, fields: k.fields, daysLabel: k.days?.label ?? null,
      daysMin: k.days?.min, daysMax: k.days?.max, defaultText: k.text, defaultSubject: k.subject, ...s.kinds[k.key],
    })),
  };
};

module.exports = {
  isReady, readSettings, saveSettings, settingsView, make, drop, tidy, wrap, commonOf,
  summary, toSend, markSent, markUnsent, leaveOut, sendAgain, history, DROPPED,
};
