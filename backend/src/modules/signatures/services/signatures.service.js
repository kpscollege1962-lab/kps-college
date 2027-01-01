// Signatures on printed documents (steps 52–54, reworked 30 Dec 2026, step 66).
//
// Each campus chooses per kind of document (Settings → Campus settings → Signatures):
//   manual   the lines print empty: signed by hand (pen) on paper
//   digital  the saved signature of whoever holds the line prints by itself, nobody clicks Sign
// Kinds (DOCS): dmc (DMCs, result cards, the multiple-exam DMC: form master of the section,
// Controller of Examinations, Principal = Campus Admin + school stamp), certificate (SLC,
// character…: Principal + stamp), exam_papers (admit cards, date sheet, duty sheet: Controller +
// Principal), fee_papers (challans, receipts, fee card, clearance slip: Accountant, the receipt the
// person who received the money, the Principal on the clearance slip).
//
// - Everyone who signs keeps their own signature (Settings → My signature): a PNG in the database.
//   The Super Admin may keep one for any account (Users' profile).
// - Nothing waits for signatures any more: students see a result once it is published and a
//   certificate once it is issued (user's choice, 30 Dec 2026). The DMC check numbers (QR) are made
//   when the results are published (worked out again when published again).
// - Whoever has to sign digitally but has no saved signature is told (Waiting for you); the Super
//   Admin is told about lines nobody can fill (no holder with a signature, no stamp).
// - The old click-to-sign rows (doc_signatures, dmc_issues) are kept as history, never printed.
const crypto = require('crypto');
const {
  sequelize, UserSignature, DmcCode, UserRoleCampus, UserGlobalRole, Role, User, Exam,
  CardIssueItem, Campus, Student, Staff, CampusStamp, Enrollment, Section,
} = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const ApiError = require('../../../utils/ApiError');
const { ROLES } = require('../../../constants/roles');

// 28 Dec 2026 (client): the school has no separate Principal: the CAMPUS ADMIN is the Principal.
const SLOTS = {
  form_master: { title: 'Form master', who: 'the form masters (Period 1 teachers)' },
  exam_controller: { roles: [ROLES.EXAM_CONTROLLER], title: 'Controller of Examinations', who: 'the Controller of Examinations' },
  principal: { roles: [ROLES.CAMPUS_ADMIN, ROLES.PRINCIPAL], title: 'Principal', who: 'the Campus Admin (as Principal)' },
  accountant: { roles: [ROLES.ACCOUNTANT], title: 'Accountant', who: 'the Accountant' },
};
// the kinds of documents, their signature lines (in print order) and where the stamp goes
const DOCS = {
  dmc: { label: 'DMCs and result cards', note: 'DMCs, result cards and the multiple-exam DMC', lines: ['form_master', 'exam_controller', 'principal'] },
  certificate: { label: 'Certificates', note: 'SLC, character, bonafide, date of birth and every other certificate', lines: ['principal'] },
  exam_papers: { label: 'Exam office papers', note: 'Admit cards, date sheet and duty sheet', lines: ['exam_controller', 'principal'] },
  fee_papers: { label: 'Fee papers', note: 'Fee challans, receipts (signed by whoever received the money), fee cards and fee clearance slips', lines: ['accountant', 'principal'] },
};
const DOC_KEYS = Object.keys(DOCS);
const MODES = ['manual', 'digital'];
// printouts of Cards & certificates → the kind of document they are
const PURPOSE_DOC = {
  result_card: 'dmc', admit_card: 'exam_papers', date_sheet: 'exam_papers',
  fee_challan: 'fee_papers', fee_receipt: 'fee_papers', fee_card: 'fee_papers', clearance_slip: 'fee_papers',
};
// card kinds that are signed (ID cards are not)
const SIGNED_KINDS = ['certificate'];
// roles that may keep their own signature (a form master is a Teacher)
const SIGNING_ROLES = [ROLES.CAMPUS_ADMIN, ROLES.PRINCIPAL, ROLES.EXAM_CONTROLLER, ROLES.TEACHER, ROLES.ACCOUNTANT];

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : '');
// the step's tables / columns are not there yet (migration not run): manual, never an error
const noTable = (err) => ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(err?.original?.code ?? err?.parent?.code);

// JSON with sorted keys, so the same content always gives the same fingerprint
const stable = (v) => {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
};
const sha = (v) => crypto.createHash('sha256').update(stable(v)).digest('hex');

// ── Manual / Digital per campus (step 66) ────────────────────────────────────
const cleanModes = (raw) => {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  return Object.fromEntries(DOC_KEYS.map((k) => [k, MODES.includes(v?.[k]) ? v[k] : 'manual']));
};
// read with plain SQL (not on the Campus model): before step 66 every document is Manual
const signingModes = async (campusId) => {
  try {
    const [rows] = await sequelize.query('SELECT signing_modes FROM campuses WHERE id = ?', { replacements: [campusId] });
    return cleanModes(rows[0]?.signing_modes ?? null);
  } catch (err) {
    if (noTable(err)) return cleanModes(null);
    throw err;
  }
};
const modeOf = async (campusId, doc) => (await signingModes(campusId))[doc];

const saveSigningModes = async (campusId, modes) => {
  if (!(await Campus.count({ where: { id: campusId } }))) throw new ApiError(404, 'Campus not found');
  const next = { ...(await signingModes(campusId)) };
  for (const k of DOC_KEYS) if (MODES.includes(modes?.[k])) next[k] = modes[k];
  try {
    await sequelize.query('UPDATE campuses SET signing_modes = ? WHERE id = ?', { replacements: [JSON.stringify(next), campusId] });
  } catch (err) {
    if (noTable(err)) throw new ApiError(409, 'Run the database step 66 first (npm run db:migrate:apply)');
    throw err;
  }
  return signingOverview(campusId); // eslint-disable-line no-use-before-define
};

// ── Who is who ───────────────────────────────────────────────────────────────
const isSuper = async (userId) => Boolean(userId) && (await UserGlobalRole.count({
  where: { user_id: userId, is_active: 1 },
  include: [{ model: Role, as: 'role', where: { name: ROLES.SUPER_ADMIN }, attributes: [] }],
})) > 0;

// the accounts holding one of the roles at the campus, in the order of the roles given
// (Principal line: Campus Admin first, then a Principal account if there is one)
const roleHolders = async (campusId, roleNames) => {
  const rows = await UserRoleCampus.findAll({
    where: { campus_id: campusId, is_active: 1 },
    include: [{ model: Role, as: 'role', where: { name: roleNames }, attributes: ['name'] }],
    attributes: ['user_id'],
    order: [['id', 'ASC']],
  });
  rows.sort((a, b) => roleNames.indexOf(a.role?.name) - roleNames.indexOf(b.role?.name));
  return [...new Set(rows.map((r) => r.user_id))];
};
const holdersOf = (campusId, slot) => (SLOTS[slot]?.roles ? roleHolders(campusId, SLOTS[slot].roles) : []);

// the form masters (Period 1 teachers) of every section of a campus, as accounts:
// Map `${classGroupId}-${sectionId}` -> [{ userId, name }] (userId null = staff without an account)
const formMastersOf = async (campusId, sessionId) => {
  const { listCampusFormMasters } = require('../../teacher/utils/formMaster');
  const list = await listCampusFormMasters(campusId, sessionId);
  const staff = list.length ? await Staff.findAll({ where: { id: [...new Set(list.map((f) => f.staffId))] }, attributes: ['id', 'user_id'] }) : [];
  const userOf = new Map(staff.map((s) => [s.id, s.user_id]));
  const out = new Map();
  for (const f of list) {
    const key = `${f.classGroupId}-${f.sectionId}`;
    if (!out.has(key)) out.set(key, []);
    const userId = userOf.get(f.staffId) ?? null;
    const known = out.get(key).some((x) => (userId ? x.userId === userId : x.name === f.staffName));
    if (!known) out.get(key).push({ userId, name: f.staffName });
  }
  return out;
};

// the sections of a class that have students this session (each prints its own form master)
const classSections = async (classGroupId, sessionId) => {
  const rows = await Enrollment.findAll({
    where: { class_group_id: classGroupId, session_id: sessionId, status: STUDIED_SESSION },
    attributes: ['section_id'], group: ['section_id'], raw: true,
  });
  const ids = rows.map((r) => r.section_id).filter(Boolean);
  if (!ids.length) return [];
  const sections = await Section.findAll({ where: { id: ids }, attributes: ['id', 'name'], order: [['name', 'ASC']] });
  return sections.map((s) => ({ id: s.id, name: s.name }));
};

// may keep their own signature (Settings shows "My signature")
const isSigner = async (userId) => (await isSuper(userId)) || (await UserRoleCampus.count({
  where: { user_id: userId, is_active: 1 },
  include: [{ model: Role, as: 'role', where: { name: SIGNING_ROLES }, attributes: [] }],
})) > 0;

// the saved signatures of some accounts: Map userId -> { userId, name, image }
const signaturesOf = async (userIds) => {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const [sigs, users] = await Promise.all([
    UserSignature.findAll({ where: { user_id: ids }, attributes: ['user_id', 'image'] }),
    User.findAll({ where: { id: ids }, attributes: ['id', 'first_name', 'last_name', 'gender'] }),
  ]);
  return new Map(sigs.map((s) => [s.user_id, { userId: s.user_id, name: userName(users.find((u) => u.id === s.user_id)) || 'Signer', image: s.image }]));
};
// the first holder (in order) who has a saved signature
const firstSigned = (holders, sigs) => holders.map((id) => sigs.get(id)).find(Boolean) ?? null;

// ── Signatures (pictures) ────────────────────────────────────────────────────
const MAX_BYTES = 300 * 1024;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const checkImage = (image) => {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(image ?? ''));
  if (!m) throw new ApiError(422, 'The picture must be a PNG');
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length < 100 || !buf.subarray(0, 8).equals(PNG)) throw new ApiError(422, 'The picture must be a PNG');
  if (buf.length > MAX_BYTES) throw new ApiError(422, 'The picture is too large (300 KB at most)');
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  if (!w || !h || w > 2000 || h > 1000) throw new ApiError(422, 'The picture has an odd size');
  return `data:image/png;base64,${m[1]}`;
};

const mySignature = async (userId) => {
  const [row, signer, superUser] = await Promise.all([UserSignature.findOne({ where: { user_id: userId } }), isSigner(userId), isSuper(userId)]);
  return { image: row?.image ?? null, updatedAt: row?.updatedAt ?? null, isSigner: signer, isSuper: superUser };
};

const putSignature = async (userId, image) => {
  const clean = checkImage(image);
  const row = await UserSignature.findOne({ where: { user_id: userId } });
  if (row) await row.update({ image: clean });
  else await UserSignature.create({ user_id: userId, image: clean });
};

const saveMySignature = async (userId, image) => {
  if (!(await isSigner(userId))) throw new ApiError(403, 'Only the form masters, the Controller of Examinations, the Accountant and the Campus Admin (Principal) keep a signature here');
  await putSignature(userId, image);
  return mySignature(userId);
};

const removeMySignature = async (userId) => {
  await UserSignature.destroy({ where: { user_id: userId } });
  return mySignature(userId);
};

// the Super Admin keeps the signature of any account (Users' profile → the account)
const assertSuper = async (userId, msg = 'Only the Super Admin can do this') => {
  if (!(await isSuper(userId))) throw new ApiError(403, msg);
};
const userSignature = async (actorId, userId) => {
  await assertSuper(actorId);
  const row = await UserSignature.findOne({ where: { user_id: userId } });
  return { userId, image: row?.image ?? null, updatedAt: row?.updatedAt ?? null };
};
const saveUserSignature = async (actorId, userId, image) => {
  await assertSuper(actorId, 'Only the Super Admin keeps signatures for other accounts');
  if (!(await User.count({ where: { id: userId } }))) throw new ApiError(404, 'Account not found');
  await putSignature(userId, image);
  return userSignature(actorId, userId);
};
const removeUserSignature = async (actorId, userId) => {
  await assertSuper(actorId, 'Only the Super Admin keeps signatures for other accounts');
  await UserSignature.destroy({ where: { user_id: userId } });
  return userSignature(actorId, userId);
};

// ── School stamp ─────────────────────────────────────────────────────────────
// One per campus (step 53), kept by the Super Admin in Campus settings (route needs update Campus).
const stampOf = async (campusId) => (await CampusStamp.findOne({ where: { campus_id: campusId } }))?.image ?? null;
const campusStamp = async (campusId) => {
  const row = await CampusStamp.findOne({ where: { campus_id: campusId } });
  return { campusId, image: row?.image ?? null, updatedAt: row?.updatedAt ?? null };
};
const saveStamp = async (userId, campusId, image) => {
  const clean = checkImage(image);
  const row = await CampusStamp.findOne({ where: { campus_id: campusId } });
  if (row) await row.update({ image: clean, updated_by: userId });
  else await CampusStamp.create({ campus_id: campusId, image: clean, updated_by: userId });
  return campusStamp(campusId);
};
const removeStamp = async (campusId) => {
  await CampusStamp.destroy({ where: { campus_id: campusId } });
  return campusStamp(campusId);
};

// ── One printed line ─────────────────────────────────────────────────────────
// { slot, sectionId, title, signed: { name, at, image, stamp, auto } | null, holderNames, missing }
// missing = Digital but nobody holding the line has a saved signature (prints empty)
const lineOf = ({ slot, sectionId = null, title = SLOTS[slot].title, holders, holderNames, sigs, digital, at, stamp }) => {
  const s = digital ? firstSigned(holders, sigs) : null;
  return {
    slot,
    sectionId,
    title,
    signed: s ? { name: s.name, at, image: s.image, stamp: stamp ?? null, auto: true } : null,
    holders: holders.length,
    holderNames,
    missing: digital && !s,
  };
};

const findUsers = async (ids) => (ids.length ? User.findAll({ where: { id: ids }, attributes: ['id', 'first_name', 'last_name', 'gender'] }) : []);
const namesOf = async (ids) => {
  const users = await findUsers(ids);
  return ids.map((id) => userName(users.find((u) => u.id === id))).filter(Boolean);
};

// ── DMCs ─────────────────────────────────────────────────────────────────────
// the result of every student of the class as it is printed on the DMC (kept with its check number)
const classSnapshots = async (exam, classGroupId) => {
  const { classResults, sessionCards, overallRemarks } = require('../../exams/services/results.service');
  const data = await classResults(exam, classGroupId);
  const sheet = await sessionCards(exam, classGroupId, data);
  const rows = overallRemarks(data.rows, sheet);
  return rows.map((r) => {
    const o = sheet.cards[r.enrollmentId]?.overall;
    return {
      examId: exam.id,
      examName: exam.name,
      enrollmentId: r.enrollmentId,
      studentId: r.student.id,
      name: r.student.fullName,
      grNo: r.student.grNo ?? null,
      rollNo: r.rollNo ?? null,
      classGroupId: data.classInfo.id,
      className: data.classInfo.name,
      sectionId: r.sectionId ?? null,
      section: r.sectionName ?? null,
      subjects: r.subjects.map((s) => ({ subject: s.subject, total: s.totalMarks, obtained: s.marks, attendance: s.attendance, passed: s.passed })),
      max: r.max,
      obtained: r.obtained,
      percent: r.result === 'pending' ? null : r.percent,
      grade: r.grade,
      result: r.result,
      sectionPosition: r.sectionPosition,
      classPosition: r.classPosition,
      remarks: r.remarks ?? null,
      overall: sheet.policy.mode === 'this' || !o ? null : { total: o.total, obtained: o.obtained, percent: o.percent, grade: o.grade, result: o.result },
    };
  }).sort((a, b) => a.enrollmentId - b.enrollmentId);
};
// what is fingerprinted / kept with a check number (the section id only helps to pick the lines)
const snapOut = (s) => {
  const { sectionId, ...rest } = s; // eslint-disable-line no-unused-vars
  return rest;
};

const findExam = async (campusId, examId) => {
  const exam = await Exam.findOne({ where: { id: examId, campus_id: campusId } });
  if (!exam) throw new ApiError(404, 'Exam not found');
  return exam;
};

// 10 letters / digits, no look-alikes; never the same as a card number
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(10), (b) => ALPHABET[b % ALPHABET.length]).join('');
const freshCodes = async (n, transaction) => {
  const out = new Set();
  while (out.size < n) {
    const batch = [];
    while (batch.length + out.size < n) batch.push(newCode());
    const [a, b] = await Promise.all([
      DmcCode.findAll({ where: { code: batch }, attributes: ['code'], transaction }),
      CardIssueItem.findAll({ where: { code: batch }, attributes: ['code'], transaction }),
    ]);
    const taken = new Set([...a, ...b].map((x) => x.code));
    for (const c of batch) if (!taken.has(c)) out.add(c);
  }
  return [...out];
};

// The check numbers (QR) of a class's DMCs, made once the results are published and worked out
// again (same numbers) when they were published again after the numbers were made.
const writeCodes = async (exam, classGroupId) => {
  const snaps = await classSnapshots(exam, classGroupId);
  if (!snaps.length) return;
  const now = new Date();
  await sequelize.transaction(async (transaction) => {
    const have = await DmcCode.findAll({ where: { exam_id: exam.id, enrollment_id: snaps.map((s) => s.enrollmentId) }, transaction, lock: transaction.LOCK.UPDATE });
    const byEnrollment = new Map(have.map((c) => [c.enrollment_id, c]));
    const need = snaps.filter((s) => !byEnrollment.has(s.enrollmentId));
    const codes = need.length ? await freshCodes(need.length, transaction) : [];
    for (const s of snaps) {
      const out = snapOut(s);
      const existing = byEnrollment.get(s.enrollmentId);
      const patch = { class_group_id: classGroupId, snapshot: JSON.stringify(out), content_hash: sha(out), signed_at: now };
      if (existing) await existing.update(patch, { transaction });
      else await DmcCode.create({ ...patch, code: codes.shift(), exam_id: exam.id, enrollment_id: s.enrollmentId }, { transaction });
    }
  });
};
const classCodes = async (exam, classGroupId) => {
  if (exam.status !== 'published') return {};
  const read = () => DmcCode.findAll({ where: { exam_id: exam.id, class_group_id: classGroupId }, attributes: ['enrollment_id', 'code', 'signed_at'] });
  let rows = await read();
  const publishedAt = exam.results_published_at ? new Date(exam.results_published_at).getTime() : 0;
  const stale = !rows.length || rows.some((r) => new Date(r.signed_at).getTime() < publishedAt);
  if (stale) {
    try {
      await writeCodes(exam, classGroupId);
    } catch (err) {
      // two prints at the same moment: the other one made them
      if (err?.name !== 'SequelizeUniqueConstraintError') throw err;
    }
    rows = await read();
  }
  return Object.fromEntries(rows.map((r) => [r.enrollment_id, r.code]));
};

// Everything about the signatures of a class's DMCs: the mode, the lines (a form master line per
// section, the Controller, the Principal with the stamp), and the check numbers once published.
// office = may read every class (read ExamResults); others: the class's form masters / Controller /
// Principal / Super Admin.
const dmcState = async (exam, classGroupId, userId, { office = true } = {}) => {
  const campusId = exam.campus_id;
  const [mode, sections, fm, controllers, principals, superUser] = await Promise.all([
    modeOf(campusId, 'dmc'),
    classSections(classGroupId, exam.session_id),
    formMastersOf(campusId, exam.session_id),
    holdersOf(campusId, 'exam_controller'),
    holdersOf(campusId, 'principal'),
    isSuper(userId),
  ]);
  const fmOf = (sectionId) => fm.get(`${classGroupId}-${sectionId}`) ?? [];
  const myFormSections = sections.filter((s) => fmOf(s.id).some((f) => f.userId === userId)).map((s) => s.id);
  if (!office && !superUser && !controllers.includes(userId) && !principals.includes(userId) && !myFormSections.length) {
    throw new ApiError(403, 'Only the exam office and the form masters of this class see its DMC signatures');
  }
  const published = exam.status === 'published';
  const digital = mode === 'digital';
  const formIds = sections.flatMap((s) => fmOf(s.id).map((f) => f.userId)).filter(Boolean);
  const [sigs, stamp] = digital && published
    ? await Promise.all([signaturesOf([...controllers, ...principals, ...formIds]), stampOf(campusId)])
    : [new Map(), null];
  const base = { sigs, digital: digital && published, at: exam.results_published_at ?? null };
  const controller = lineOf({ ...base, slot: 'exam_controller', holders: controllers, holderNames: await namesOf(controllers) });
  const principal = lineOf({ ...base, slot: 'principal', holders: principals, holderNames: await namesOf(principals), stamp });
  const sectionLines = sections.map((sec) => {
    const f = fmOf(sec.id);
    return { sectionName: sec.name, ...lineOf({ ...base, slot: 'form_master', sectionId: sec.id, holders: f.map((x) => x.userId).filter(Boolean), holderNames: f.map((x) => x.name) }) };
  });
  return {
    mode,
    digital,
    published,
    slots: [controller, principal],
    sections: sectionLines,
    mySections: myFormSections,
    // nothing waits for signatures: a published result is out (students see it)
    issued: published,
    missing: digital && published ? [...sectionLines.filter((l) => l.missing).map((l) => `Form master of ${l.sectionName}`), ...[controller, principal].filter((l) => l.missing).map((l) => (l.slot === 'principal' ? 'Principal (Campus Admin)' : l.title))] : [],
    noStamp: digital && published && !stamp,
    codes: await classCodes(exam, classGroupId),
    isSuper: superUser,
  };
};

const dmcSigning = async (campusId, examId, classGroupId, userId = null, { office = true } = {}) => {
  try {
    const exam = await findExam(campusId, examId);
    return await dmcState(exam, classGroupId, userId, { office });
  } catch (err) {
    if (noTable(err)) return null; // steps 52–54 not run yet: no signatures
    throw err;
  }
};

// What a student's DMC prints: their section's form master line + the Controller + the Principal,
// and their check number (the shape signFields / dmcCode use in the frontend).
const printSigning = (state, sectionId, enrollmentIds = null) => {
  if (!state) return null;
  const pick = (l) => ({ slot: l.slot, title: l.title, signed: l.signed ? { name: l.signed.name, at: l.signed.at, image: l.signed.image, stamp: l.signed.stamp } : null });
  const fmLine = state.sections.find((l) => l.sectionId === sectionId);
  const codes = enrollmentIds ? Object.fromEntries(Object.entries(state.codes).filter(([k]) => enrollmentIds.includes(Number(k)))) : state.codes;
  return { complete: state.issued, mode: state.mode, slots: [...(fmLine ? [pick(fmLine)] : []), ...state.slots.map(pick)], codes };
};

// kept for exams.service (unpublishing): the old click-to-sign rows are history now, nothing to do
const voidDmcSignatures = async () => {};

// The exams whose results students may see: every published one (30 Dec 2026: nothing waits for
// signatures any more).
const issuedExamIds = async (examIds) => {
  if (!examIds.length) return new Set();
  const rows = await Exam.findAll({ where: { id: examIds, status: 'published' }, attributes: ['id'], raw: true });
  return new Set(rows.map((r) => r.id));
};

// ── Certificates ─────────────────────────────────────────────────────────────
// the Principal line of a certificate issue (null = this kind of card is not signed)
const issueSigning = async (campusId, issue) => {
  if (!issue || !SIGNED_KINDS.includes(issue.kind)) return null;
  const cid = issue.campus_id ?? campusId;
  const [mode, principals] = await Promise.all([modeOf(cid, 'certificate'), holdersOf(cid, 'principal')]);
  const digital = mode === 'digital' && issue.status !== 'withdrawn';
  const [sigs, stamp] = digital ? await Promise.all([signaturesOf(principals), stampOf(cid)]) : [new Map(), null];
  const line = lineOf({ slot: 'principal', holders: principals, holderNames: await namesOf(principals), sigs, digital, at: issue.issue_date ?? issue.createdAt ?? null, stamp });
  return { mode, digital: mode === 'digital', slots: [line], complete: true, withdrawn: issue.status === 'withdrawn', missing: line.missing ? ['Principal (Campus Admin)'] : [], noStamp: digital && !stamp };
};

const issueSigningById = async (campusId, issueId) => {
  const { CardIssue } = require('../../../models');
  const issue = await CardIssue.findOne({ where: { id: issueId, campus_id: campusId } });
  if (!issue) throw new ApiError(404, 'Issue not found');
  return issueSigning(campusId, issue);
};

// kept for cards.service: certificates no longer keep their own signature rows
const voidIssueSignatures = async () => {};
// every certificate issue reaches the person (nothing waits for a signature)
const issuesSigned = async (issues) => new Set(issues.filter((i) => SIGNED_KINDS.includes(i.kind)).map((i) => i.id));

// ── Other printouts (exam office papers, fee papers) ─────────────────────────
// The design {fields} of a printout: sign_exam_controller, sign_principal, sign_accountant, stamp
// (empty in Manual mode), and for receipts _receivers { userId: picture } (the person who
// received the money). DMCs take theirs from dmcSigning (per section), certificates from the issue.
const printSigns = async (campusId, doc, { receivers = false } = {}) => {
  const empty = { mode: 'manual', sign_exam_controller: '', sign_principal: '', sign_accountant: '', stamp: '', _receivers: {}, _signers: {} };
  if (!DOCS[doc] || doc === 'dmc' || doc === 'certificate') return empty;
  let mode;
  try {
    mode = await modeOf(campusId, doc);
  } catch (err) {
    if (noTable(err)) return empty;
    throw err;
  }
  if (mode !== 'digital') return { ...empty, mode };
  const slots = DOCS[doc].lines;
  const holders = Object.fromEntries(await Promise.all(slots.map(async (s) => [s, await holdersOf(campusId, s)])));
  let receiverIds = [];
  if (receivers) {
    // everyone who has received a fee payment at this campus (their signature goes on their receipts)
    const [rows] = await sequelize.query(
      'SELECT DISTINCT p.received_by AS id FROM fee_payments p JOIN fee_challans c ON c.id = p.challan_id WHERE c.campus_id = ? AND p.received_by IS NOT NULL',
      { replacements: [campusId] },
    );
    receiverIds = rows.map((r) => r.id);
  }
  const [sigs, stamp] = await Promise.all([signaturesOf([...Object.values(holders).flat(), ...receiverIds]), stampOf(campusId)]);
  const out = { ...empty, mode, stamp: stamp ?? '' };
  for (const s of slots) {
    const who = firstSigned(holders[s], sigs);
    out[`sign_${s}`] = who?.image ?? '';
    out._signers[s] = who?.name ?? null;
  }
  out._receivers = Object.fromEntries(receiverIds.map((id) => [id, sigs.get(id)?.image]).filter(([, img]) => img));
  return out;
};
// for GET /print-design/:purpose (Cards & certificates printouts)
const printoutSigns = async (campusId, purpose) => {
  const doc = PURPOSE_DOC[purpose];
  if (!doc || doc === 'dmc') return {};
  return printSigns(campusId, doc, { receivers: purpose === 'fee_receipt' });
};

// ── Campus settings → Signatures ─────────────────────────────────────────────
// Per kind of document: the mode and, per line, who signs it (whose saved signature prints).
const signingOverview = async (campusId) => {
  const { sessionIdsFor } = require('../../../utils/currentSession');
  const [modes, sessionIds] = await Promise.all([signingModes(campusId), sessionIdsFor(null).catch(() => [])]);
  const holders = Object.fromEntries(await Promise.all(['exam_controller', 'principal', 'accountant'].map(async (s) => [s, await holdersOf(campusId, s)])));
  // form masters of every active session (two may be active together after a partial promotion)
  const fm = new Map((await Promise.all(sessionIds.map((id) => formMastersOf(campusId, id)))).flatMap((m) => [...m]));
  const masters = [...fm.values()].flat();
  const masterIds = [...new Set(masters.map((f) => f.userId).filter(Boolean))];
  const [sigs, stamp] = await Promise.all([signaturesOf([...Object.values(holders).flat(), ...masterIds]), stampOf(campusId)]);
  const people = async (ids) => {
    const users = await findUsers(ids);
    return ids.map((id) => ({ userId: id, name: userName(users.find((u) => u.id === id)), hasSignature: sigs.has(id) }));
  };
  const lineInfo = async (slot) => {
    if (slot === 'form_master') {
      const sections = fm.size;
      const signed = [...fm.values()].filter((list) => list.some((f) => f.userId && sigs.has(f.userId))).length;
      const without = [...new Set(masters.filter((f) => !f.userId || !sigs.has(f.userId)).map((f) => f.name))];
      return { slot, title: SLOTS[slot].title, sections, signedSections: signed, without, signer: null, people: [], userIds: masterIds };
    }
    const list = await people(holders[slot]);
    const signer = list.find((p) => p.hasSignature) ?? null;
    return { slot, title: slot === 'principal' ? 'Principal (Campus Admin)' : SLOTS[slot].title, signer: signer?.name ?? null, people: list };
  };
  const docs = [];
  for (const key of DOC_KEYS) {
    docs.push({
      key, label: DOCS[key].label, note: DOCS[key].note, mode: modes[key],
      lines: await Promise.all(DOCS[key].lines.map(lineInfo)),
      receiver: key === 'fee_papers',
    });
  }
  return { campusId, modes, docs, hasStamp: Boolean(stamp) };
};

// ── Waiting for you (pop-up + Home) ──────────────────────────────────────────
// Digital documents print the saved signatures by themselves, so what waits is a MISSING one:
// someone who signs a digital document without a saved signature ("Add your signature"); the Super
// Admin is told about lines nobody can fill and a missing stamp.
const myWaiting = async (userId) => {
  try {
    const superUser = await isSuper(userId);
    const campusIds = superUser
      ? (await Campus.findAll({ attributes: ['id'], raw: true })).map((c) => c.id)
      : [...new Set((await UserRoleCampus.findAll({
        where: { user_id: userId, is_active: 1 },
        include: [{ model: Role, as: 'role', where: { name: SIGNING_ROLES }, attributes: [] }],
        attributes: ['campus_id'], raw: true,
      })).map((r) => r.campus_id))];
    if (!campusIds.length) return { items: [] };
    const hasOwn = Boolean(await UserSignature.count({ where: { user_id: userId } }));
    const campuses = await Campus.findAll({ where: { id: campusIds }, attributes: ['id', 'name'], order: [['id', 'ASC']] });
    const items = [];
    for (const campus of campuses) {
      const modes = await signingModes(campus.id);
      const digitalDocs = DOC_KEYS.filter((k) => modes[k] === 'digital');
      if (!digitalDocs.length) continue;
      const ov = await signingOverview(campus.id);
      const myDocs = new Set();
      for (const d of ov.docs.filter((x) => x.mode === 'digital')) {
        for (const l of d.lines) {
          if (l.slot === 'form_master') {
            if (l.userIds.includes(userId)) myDocs.add(d.label);
            if (superUser && l.sections > l.signedSections) {
              items.push({
                key: `sig-missing:${campus.id}:${d.key}:form_master:${l.signedSections}/${l.sections}`, kind: 'signature',
                title: `${l.sections - l.signedSections} form master signature(s) missing: ${d.label}`,
                text: `${l.without.slice(0, 4).join(', ')}${l.without.length > 4 ? '…' : ''} have no saved signature: their sections print without it.`,
                link: `/portal/users`, campusName: campus.name,
              });
            }
          } else {
            if (l.people.some((p) => p.userId === userId)) myDocs.add(d.label);
            if (superUser && !l.signer) {
              items.push({
                key: `sig-missing:${campus.id}:${d.key}:${l.slot}`, kind: 'signature',
                title: `No signature for the ${l.title}: ${d.label}`,
                text: l.people.length ? `${l.people.map((p) => p.name).join(', ')} has no saved signature: add it in Users' profile → the account → Signature.` : `Nobody holds this role at the campus: the line prints empty.`,
                link: `/portal/users`, campusName: campus.name,
              });
            }
          }
        }
      }
      if (myDocs.size && !hasOwn) {
        items.push({
          key: `sig-mine:${campus.id}:${[...myDocs].sort().join('|')}`, kind: 'signature',
          title: 'Add your signature',
          text: `${[...myDocs].join(', ')} are signed digitally: your saved signature prints on them by itself. Settings → My signature.`,
          link: '/portal/account', campusName: campus.name,
        });
      }
      const needStamp = ov.docs.some((d) => d.mode === 'digital' && d.lines.some((l) => l.slot === 'principal'));
      if (superUser && needStamp && !ov.hasStamp) {
        items.push({
          key: `stamp-missing:${campus.id}`, kind: 'signature', title: 'No school stamp',
          text: 'Digital documents print the stamp beside the Principal: upload it in Campus settings.',
          link: `/portal/campus-settings?campus=${campus.id}`, campusName: campus.name,
        });
      }
    }
    return { items };
  } catch (err) {
    if (noTable(err)) return { items: [] };
    throw err;
  }
};

// ── Public check (QR) ────────────────────────────────────────────────────────
const signedByOf = (lines) => lines.filter((l) => l.signed).map((l) => ({ title: l.title, name: l.signed.name, at: l.signed.at, appliedBySuper: false }));

// a certificate's signing for the check page (always complete: nothing waits for a signature)
const certificateCheck = async (issue) => {
  if (!SIGNED_KINDS.includes(issue.kind)) return null;
  try {
    const st = await issueSigning(issue.campus_id, issue);
    return { complete: true, signedBy: signedByOf(st?.slots ?? []) };
  } catch (err) {
    if (noTable(err)) return null;
    throw err;
  }
};

// a DMC check number: the result as published, and whether it still stands. null = no such number.
const verifyDmc = async (code) => {
  let row;
  try {
    row = await DmcCode.findOne({ where: { code } });
  } catch (err) {
    if (noTable(err)) return null;
    throw err;
  }
  if (!row) return null;
  const exam = await Exam.findByPk(row.exam_id, { include: [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }] });
  const published = exam?.status === 'published';
  let now = null;
  let lines = [];
  if (published) {
    const state = await dmcState(exam, row.class_group_id, null); // also renews the numbers after a new publish
    row = (await DmcCode.findOne({ where: { code } })) ?? row;
    now = (await classSnapshots(exam, row.class_group_id)).find((s) => s.enrollmentId === row.enrollment_id) ?? null;
    lines = printSigning(state, now?.sectionId ?? null).slots;
  }
  const signed = JSON.parse(row.snapshot);
  let state = published ? 'valid' : 'cancelled';
  if (state === 'valid' && (!now || sha(snapOut(now)) !== row.content_hash)) state = 'changed';
  const student = await Student.findByPk(signed.studentId, { attributes: ['id', 'photo_url'] });
  return {
    type: 'dmc',
    state,
    code: row.code,
    campusName: exam?.campus?.name ?? '',
    examName: signed.examName,
    name: signed.name,
    className: signed.className,
    section: signed.section,
    rollNo: signed.rollNo,
    photoUrl: student?.photo_url ?? null,
    subjects: signed.subjects,
    max: signed.max,
    obtained: signed.obtained,
    percent: signed.percent,
    grade: signed.grade,
    result: signed.result,
    sectionPosition: signed.sectionPosition,
    classPosition: signed.classPosition,
    remarks: signed.remarks,
    overall: signed.overall,
    signedOn: row.signed_at,
    signedBy: signedByOf(lines),
  };
};

module.exports = {
  SLOTS, DOCS, SIGNED_KINDS, PURPOSE_DOC,
  signingModes, saveSigningModes, signingOverview, printSigns, printoutSigns,
  mySignature, saveMySignature, removeMySignature, userSignature, saveUserSignature, removeUserSignature,
  campusStamp, saveStamp, removeStamp,
  dmcSigning, printSigning, voidDmcSignatures, classSnapshots, issuedExamIds,
  issueSigning, issueSigningById, voidIssueSignatures, issuesSigned,
  myWaiting, certificateCheck, verifyDmc, sha,
};
