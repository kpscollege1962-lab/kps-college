// Digital signatures on DMCs and certificates (Dec 2026, steps 52–54).
//
// - Everyone who signs keeps their own signature (Settings → My signature): a PNG, stored in the
//   database, never a public file. The Super Admin may also keep one for any account.
// - DMCs (per exam + class, once the results are final = "published"): the FORM MASTER of each
//   section (Period 1 teacher) signs their section, the Controller of Examinations the class; the
//   campus's school stamp goes beside the Controller's signature. When every line is signed the
//   Controller clicks Issue; the Campus Admin, the Principal or the Super Admin approves (issued:
//   students see their result and DMC, each DMC gets its check number / QR) or sends it back.
// - Certificates (card kind 'certificate', per issue): the Principal, with the stamp. A certificate
//   reaches the student only once it is signed.
// - The Super Admin has every authority: signs any line with any saved signature (applied_by),
//   takes any signature back, issues / approves / withdraws.
// - Signing copies the picture onto the signature row and stores a SHA-256 fingerprint of what was
//   signed. Unpublishing the results, re-issuing / changing / withdrawing a certificate cancels the
//   signatures (voided, never deleted).
// - Whoever has to sign / issue / approve is told (myWaiting → pop-up + Home); when nobody holds
//   that role at the campus, the Super Admin is told instead.
const crypto = require('crypto');
const { Op } = require('sequelize');
const {
  sequelize, UserSignature, DocSignature, DmcCode, DmcIssue, UserRoleCampus, UserGlobalRole, Role, User, Exam, ExamPaper,
  CardIssue, CardIssueItem, Campus, Student, Staff, CampusStamp, Enrollment, Section, ClassGroup,
} = require('../../../models');
const { STUDIED_SESSION } = require('../../../utils/enrollmentStatus');
const ApiError = require('../../../utils/ApiError');
const { ROLES } = require('../../../constants/roles');

// 28 Dec 2026 (client): the school has no separate Principal: the CAMPUS ADMIN is the Principal and
// signs the Principal line (DMCs and certificates). A Principal role account, if one is ever given,
// may sign it too.
const SLOTS = {
  form_master: { title: 'Form master' },
  exam_controller: { roles: [ROLES.EXAM_CONTROLLER], title: 'Controller of Examinations', who: 'the Controller of Examinations' },
  principal: { roles: [ROLES.CAMPUS_ADMIN, ROLES.PRINCIPAL], title: 'Principal', who: 'the Campus Admin (as Principal)' },
};
// who must sign, in the order the lines are printed (DMCs: form master, Controller, Principal = Campus Admin)
const REQUIRED = { dmc: ['form_master', 'exam_controller', 'principal'], card_issue: ['principal'] };
// the line the school stamp goes beside (the Principal's, on DMCs too since 28 Dec 2026)
const STAMP_SLOT = { dmc: 'principal', card_issue: 'principal' };
// card kinds that are signed (ID cards are not)
const SIGNED_KINDS = ['certificate'];
// roles that may keep their own signature (a form master is a Teacher)
const SIGNING_ROLES = [ROLES.CAMPUS_ADMIN, ROLES.PRINCIPAL, ROLES.EXAM_CONTROLLER, ROLES.TEACHER];
// who approves issued DMCs (besides the Super Admin)
const APPROVER_ROLES = [ROLES.CAMPUS_ADMIN, ROLES.PRINCIPAL];
const ROLE_LABEL = {
  SUPER_ADMIN: 'Super Admin', SCHOOL_ADMIN: 'School Admin', CAMPUS_ADMIN: 'Campus Admin', PRINCIPAL: 'Principal',
  TEACHER: 'Teacher', EXAM_CONTROLLER: 'Controller of Examinations', ACCOUNTANT: 'Accountant', RECEPTIONIST: 'Receptionist',
  LIBRARIAN: 'Librarian', PRO: 'PRO', CHIEF_PROCTOR: 'Chief Proctor',
};

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : '');
// the step's tables / columns are not there yet (migration not run): no signing, never an error
const noTable = (err) => ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(err?.original?.code ?? err?.parent?.code);

// JSON with sorted keys, so the same content always gives the same fingerprint
const stable = (v) => {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
};
const sha = (v) => crypto.createHash('sha256').update(stable(v)).digest('hex');

// ── Who is who ───────────────────────────────────────────────────────────────
const isSuper = async (userId) => Boolean(userId) && (await UserGlobalRole.count({
  where: { user_id: userId, is_active: 1 },
  include: [{ model: Role, as: 'role', where: { name: ROLES.SUPER_ADMIN }, attributes: [] }],
})) > 0;

const roleHolders = async (campusId, roleNames) => {
  const rows = await UserRoleCampus.findAll({
    where: { campus_id: campusId, is_active: 1 },
    include: [{ model: Role, as: 'role', where: { name: roleNames }, attributes: [] }],
    attributes: ['user_id'],
  });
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

// the sections of a class that have students this session (each gets a form master line)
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
  if (!(await isSigner(userId))) throw new ApiError(403, 'Only the form masters, the Controller of Examinations and the Campus Admin (Principal) keep a signature here');
  await putSignature(userId, image);
  return mySignature(userId);
};

// removing it never touches documents already signed (they keep their copy)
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

// The Super Admin's choice when signing: every saved signature of someone with a role at this
// campus (or a whole-school role), with their roles.
const signatureOptions = async (campusId, actorId) => {
  await assertSuper(actorId);
  const sigs = await UserSignature.findAll({ attributes: ['user_id', 'image'] });
  if (!sigs.length) return { options: [] };
  const ids = sigs.map((s) => s.user_id);
  const [people, campusRoles, globalRoles] = await Promise.all([
    User.findAll({ where: { id: ids }, attributes: ['id', 'first_name', 'last_name', 'gender'] }),
    UserRoleCampus.findAll({ where: { user_id: ids, campus_id: campusId, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }], attributes: ['user_id'] }),
    UserGlobalRole.findAll({ where: { user_id: ids, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }], attributes: ['user_id'] }),
  ]);
  const rolesOf = (id) => [...new Set([...globalRoles, ...campusRoles].filter((r) => r.user_id === id).map((r) => ROLE_LABEL[r.role?.name] ?? r.role?.name).filter(Boolean))];
  const options = sigs
    .map((s) => ({ userId: s.user_id, name: userName(people.find((u) => u.id === s.user_id)), roles: rolesOf(s.user_id), image: s.image }))
    .filter((o) => o.roles.length);
  options.sort((a, b) => a.name.localeCompare(b.name));
  return { options };
};

// ── School stamp ─────────────────────────────────────────────────────────────
// One per campus (step 53), kept by the Super Admin in Campus settings (route needs update
// Campus). Printed beside the Controller's signature on DMCs and the Principal's on certificates;
// signed documents keep their own copy, so changing / removing it never touches them.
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

// ── Lines of a document ──────────────────────────────────────────────────────
const liveOf = (docType, where, transaction) => DocSignature.findAll({
  where: { ...where, doc_type: docType, voided_at: null }, order: [['signed_at', 'ASC']], transaction,
});
const sameSection = (s, sectionId) => (s.section_id ?? null) === (sectionId ?? null);

// one signature line: who signed (or who should), may I sign / take it back
const lineOf = ({ slot, sectionId = null, live, holders, holderNames, userId, superUser, open, locked }) => {
  const s = live.find((x) => x.slot === slot && sameSection(x, sectionId));
  const mine = Boolean(s) && Boolean(userId) && ((s.user_id === userId && !s.applied_by) || s.applied_by === userId);
  return {
    slot,
    sectionId,
    title: SLOTS[slot].title,
    signed: s ? {
      id: s.id, name: s.signer_name, at: s.signed_at, image: s.image, stamp: s.stamp ?? null, appliedBy: Boolean(s.applied_by), mine,
    } : null,
    holders: holders.length,
    holderNames,
    canSign: !s && open && Boolean(userId) && (holders.includes(userId) || superUser),
    canWithdraw: Boolean(s) && !locked && (mine || superUser),
  };
};

const findUsers = async (ids) => (ids.length ? User.findAll({ where: { id: ids }, attributes: ['id', 'first_name', 'last_name', 'gender'] }) : []);
const namesOf = async (ids) => (await findUsers(ids)).map(userName);

// ── DMCs ─────────────────────────────────────────────────────────────────────
// the result of every student of the class as it is printed on the DMC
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

const LOCKED = ['pending', 'issued'];
const issueDto = async (issue) => {
  if (!issue) return null;
  const people = await findUsers([issue.requested_by, issue.decided_by].filter(Boolean));
  const nameOf = (id) => (id ? userName(people.find((u) => u.id === id)) || null : null);
  return {
    status: issue.status,
    requestedBy: nameOf(issue.requested_by),
    requestedAt: issue.requested_at,
    decidedBy: nameOf(issue.decided_by),
    decidedAt: issue.decided_at,
    note: issue.note ?? null,
  };
};

// Everything about the DMCs of one class: the lines (Controller + a form master line per section),
// the issue (pending / issued / returned / withdrawn), what the signed-in person may do, and the
// check numbers once issued. office = may read every class (read ExamResults).
const dmcState = async (exam, classGroupId, userId, { office = true } = {}) => {
  const campusId = exam.campus_id;
  const [live, issue, sections, fm, controllers, principals, approvers, superUser] = await Promise.all([
    exam.status === 'published' ? liveOf('dmc', { exam_id: exam.id, class_group_id: classGroupId }) : [],
    DmcIssue.findOne({ where: { exam_id: exam.id, class_group_id: classGroupId } }),
    classSections(classGroupId, exam.session_id),
    formMastersOf(campusId, exam.session_id),
    holdersOf(campusId, 'exam_controller'),
    holdersOf(campusId, 'principal'),
    roleHolders(campusId, APPROVER_ROLES),
    isSuper(userId),
  ]);
  const fmOf = (sectionId) => fm.get(`${classGroupId}-${sectionId}`) ?? [];
  const myFormSections = sections.filter((s) => fmOf(s.id).some((f) => f.userId === userId)).map((s) => s.id);
  if (!office && !superUser && !controllers.includes(userId) && !approvers.includes(userId) && !myFormSections.length) {
    throw new ApiError(403, 'Only the exam office and the form masters of this class see its DMC signatures');
  }
  const published = exam.status === 'published';
  const status = issue?.status ?? null;
  const locked = LOCKED.includes(status);
  const open = published && !locked;
  const base = { live, userId, superUser, open, locked };
  const controller = lineOf({ ...base, slot: 'exam_controller', holders: controllers, holderNames: await namesOf(controllers) });
  const principal = lineOf({ ...base, slot: 'principal', holders: principals, holderNames: await namesOf(principals) });
  const sectionLines = sections.map((sec) => {
    const f = fmOf(sec.id);
    return {
      sectionName: sec.name,
      ...lineOf({ ...base, slot: 'form_master', sectionId: sec.id, holders: f.map((x) => x.userId).filter(Boolean), holderNames: f.map((x) => x.name) }),
    };
  });
  const complete = published && Boolean(controller.signed) && Boolean(principal.signed) && sectionLines.length > 0 && sectionLines.every((l) => l.signed);
  const issued = published && status === 'issued';
  let codes = {};
  if (issued) {
    const rows = await DmcCode.findAll({ where: { exam_id: exam.id, class_group_id: classGroupId }, attributes: ['enrollment_id', 'code'] });
    codes = Object.fromEntries(rows.map((r) => [r.enrollment_id, r.code]));
  }
  const canSignAny = controller.canSign || principal.canSign || sectionLines.some((l) => l.canSign);
  return {
    published,
    slots: [controller, principal],
    sections: sectionLines,
    mySections: myFormSections,
    complete,
    issued,
    issue: await issueDto(issue),
    isSuper: superUser,
    canIssue: complete && !locked && (controllers.includes(userId) || superUser),
    canApprove: published && status === 'pending' && (approvers.includes(userId) || superUser),
    canCancelRequest: status === 'pending' && (issue.requested_by === userId || controllers.includes(userId)),
    canWithdrawIssue: issued && (approvers.includes(userId) || superUser),
    codes,
    hasMySignature: canSignAny && !superUser ? Boolean(await UserSignature.count({ where: { user_id: userId } })) : null,
    hasCampusStamp: principal.canSign ? Boolean(await CampusStamp.count({ where: { campus_id: campusId } })) : null,
  };
};

const dmcSigning = async (campusId, examId, classGroupId, userId = null, { office = true } = {}) => {
  try {
    const exam = await findExam(campusId, examId);
    return await dmcState(exam, classGroupId, userId, { office });
  } catch (err) {
    if (noTable(err)) return null; // steps 52–54 not run yet: no signing
    throw err;
  }
};

// What a student's DMC prints: their section's form master line + the Controller, the check
// number only once issued (the shape signFields / dmcCode use in the frontend).
const printSigning = (state, sectionId, enrollmentIds = null) => {
  if (!state) return null;
  const pick = (l) => ({ slot: l.slot, title: l.title, signed: l.signed ? { name: l.signed.name, at: l.signed.at, image: l.signed.image, stamp: l.signed.stamp } : null });
  const fmLine = state.sections.find((l) => l.sectionId === sectionId);
  const codes = enrollmentIds ? Object.fromEntries(Object.entries(state.codes).filter(([k]) => enrollmentIds.includes(Number(k)))) : state.codes;
  return { complete: state.issued, slots: [...(fmLine ? [pick(fmLine)] : []), ...state.slots.map(pick)], codes };
};

// whose signature goes on the line: the signer's own, or (Super Admin) someone's saved signature
const signerFor = async ({ campusId, docType, slot, holders, userId, superUser, signerUserId, who }) => {
  if (!REQUIRED[docType].includes(slot)) throw new ApiError(422, 'Unknown signature line');
  if (!holders.includes(userId) && !superUser) throw new ApiError(403, `Only ${who} signs on this line`);
  const signerId = superUser && signerUserId ? signerUserId : userId;
  const [sig, user] = await Promise.all([
    UserSignature.findOne({ where: { user_id: signerId } }),
    User.findByPk(signerId, { attributes: ['id', 'first_name', 'last_name', 'gender'] }),
  ]);
  if (!sig) {
    throw new ApiError(422, signerId === userId ? 'Add your signature first: Settings → My signature' : `${userName(user) || 'This account'} has no saved signature`);
  }
  const stamp = slot === STAMP_SLOT[docType] ? (await CampusStamp.findOne({ where: { campus_id: campusId } }))?.image ?? null : null;
  return { userId: signerId, appliedBy: signerId !== userId ? userId : null, image: sig.image, stamp, name: userName(user) || 'Signer' };
};

const signDmc = async (campusId, { examId, classGroupId, slot, sectionId = null, signerUserId = null }, userId) => {
  const exam = await findExam(campusId, examId);
  if (exam.status !== 'published') throw new ApiError(409, 'DMCs are signed once the results are final (published)');
  const issue = await DmcIssue.findOne({ where: { exam_id: exam.id, class_group_id: classGroupId } });
  if (issue?.status === 'pending') throw new ApiError(409, 'These DMCs are waiting for approval: send them back first');
  if (issue?.status === 'issued') throw new ApiError(409, 'These DMCs are issued: withdraw the issue first');
  const superUser = await isSuper(userId);
  let holders;
  let who;
  let section = null;
  if (slot === 'form_master') {
    if (!sectionId) throw new ApiError(422, 'Choose the section');
    if (!(await classSections(classGroupId, exam.session_id)).some((s) => s.id === sectionId)) throw new ApiError(422, 'That section has no students in this class');
    holders = ((await formMastersOf(campusId, exam.session_id)).get(`${classGroupId}-${sectionId}`) ?? []).map((f) => f.userId).filter(Boolean);
    who = 'the form master (Period 1 teacher) of this section';
    section = sectionId;
  } else {
    holders = await holdersOf(campusId, slot);
    who = `${SLOTS[slot]?.who ?? 'the signer'} of this campus`;
  }
  const signer = await signerFor({ campusId, docType: 'dmc', slot, holders, userId, superUser, signerUserId, who });
  const snaps = await classSnapshots(exam, classGroupId);
  const mine = section ? snaps.filter((s) => s.sectionId === section) : snaps;
  if (!mine.length) throw new ApiError(422, 'No students to sign for');
  await sequelize.transaction(async (transaction) => {
    const live = await liveOf('dmc', { exam_id: exam.id, class_group_id: classGroupId }, transaction);
    const already = live.find((s) => s.slot === slot && sameSection(s, section));
    if (already) throw new ApiError(409, `Already signed by ${already.signer_name}`);
    await DocSignature.create({
      campus_id: campusId, doc_type: 'dmc', exam_id: exam.id, class_group_id: classGroupId, section_id: section, slot,
      user_id: signer.userId, signer_name: signer.name, applied_by: signer.appliedBy, image: signer.image, stamp: signer.stamp,
      content_hash: sha(mine.map(snapOut)), signed_at: new Date(),
    }, { transaction });
  });
  return dmcState(exam, classGroupId, userId);
};

// The Controller (or the Super Admin) sends the fully signed DMCs of a class for approval.
const issueDmc = async (campusId, { examId, classGroupId }, userId) => {
  const exam = await findExam(campusId, examId);
  const state = await dmcState(exam, classGroupId, userId);
  if (!state.published) throw new ApiError(409, 'The results are not final (published) yet');
  if (state.issue?.status === 'pending') throw new ApiError(409, 'Already waiting for approval');
  if (state.issue?.status === 'issued') throw new ApiError(409, 'Already issued');
  if (!state.complete) {
    const missing = [
      ...state.sections.filter((l) => !l.signed).map((l) => `form master of ${l.sectionName}`),
      ...state.slots.filter((l) => !l.signed).map((l) => (l.slot === 'principal' ? 'Principal (Campus Admin)' : l.title)),
    ];
    throw new ApiError(409, `Not signed yet: ${missing.join(', ') || 'no students'}`);
  }
  if (!state.canIssue) throw new ApiError(403, 'Only the Controller of Examinations (or the Super Admin) issues the DMCs');
  const row = await DmcIssue.findOne({ where: { exam_id: exam.id, class_group_id: classGroupId } });
  const patch = { status: 'pending', requested_by: userId, requested_at: new Date(), decided_by: null, decided_at: null, note: null };
  if (row) await row.update(patch);
  else await DmcIssue.create({ ...patch, campus_id: campusId, exam_id: exam.id, class_group_id: classGroupId });
  return dmcState(exam, classGroupId, userId);
};

// Campus Admin / Principal / Super Admin: approve (issued: check numbers made with the result as it
// is now) or send back (note). The requester / Controller may also take a pending request back.
const decideDmc = async (campusId, { examId, classGroupId, approve, note }, userId) => {
  const exam = await findExam(campusId, examId);
  const state = await dmcState(exam, classGroupId, userId);
  if (state.issue?.status !== 'pending') throw new ApiError(409, 'Nothing is waiting for approval');
  if (approve) {
    if (!state.canApprove) throw new ApiError(403, 'Only the Campus Admin, the Principal or the Super Admin approves');
    if (!state.complete) throw new ApiError(409, 'Not every line is signed any more');
  } else {
    if (!state.canApprove && !state.canCancelRequest) throw new ApiError(403, 'Only the Campus Admin, the Principal or the Super Admin decides');
    if (state.canApprove && !state.canCancelRequest && !String(note ?? '').trim()) throw new ApiError(422, 'Write why it is sent back');
  }
  await sequelize.transaction(async (transaction) => {
    const row = await DmcIssue.findOne({ where: { exam_id: exam.id, class_group_id: classGroupId }, transaction, lock: transaction.LOCK.UPDATE });
    if (row?.status !== 'pending') throw new ApiError(409, 'Nothing is waiting for approval');
    const now = new Date();
    if (!approve) {
      await row.update({ status: 'returned', decided_by: userId, decided_at: now, note: String(note ?? '').trim().slice(0, 300) || 'Taken back' }, { transaction });
      return;
    }
    // the check numbers (kept when the class is issued again) with the result as it is issued now
    const snaps = await classSnapshots(exam, classGroupId);
    const have = await DmcCode.findAll({ where: { exam_id: exam.id, enrollment_id: snaps.map((s) => s.enrollmentId) }, transaction });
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
    await row.update({ status: 'issued', decided_by: userId, decided_at: now, note: null }, { transaction });
  });
  return dmcState(exam, classGroupId, userId);
};

// take issued DMCs back (students no longer see them; their QR checks say Cancelled)
const withdrawDmcIssue = async (campusId, { examId, classGroupId, reason }, userId) => {
  const exam = await findExam(campusId, examId);
  const state = await dmcState(exam, classGroupId, userId);
  if (!state.issued) throw new ApiError(409, 'These DMCs are not issued');
  if (!state.canWithdrawIssue) throw new ApiError(403, 'Only the Campus Admin, the Principal or the Super Admin withdraws issued DMCs');
  if (!String(reason ?? '').trim()) throw new ApiError(422, 'Write why the DMCs are withdrawn');
  await DmcIssue.update(
    { status: 'withdrawn', decided_by: userId, decided_at: new Date(), note: String(reason).trim().slice(0, 300) },
    { where: { exam_id: exam.id, class_group_id: classGroupId } },
  );
  return dmcState(exam, classGroupId, userId);
};

// unpublishing the results cancels every signature and every issue of the exam
const voidDmcSignatures = async (examId, reason, userId, transaction) => {
  try {
    await DocSignature.update(
      { voided_at: new Date(), voided_by: userId ?? null, void_reason: reason },
      { where: { doc_type: 'dmc', exam_id: examId, voided_at: null }, transaction },
    );
    await DmcIssue.update(
      { status: 'withdrawn', decided_by: userId ?? null, decided_at: new Date(), note: reason },
      { where: { exam_id: examId, status: LOCKED }, transaction },
    );
  } catch (err) {
    if (!noTable(err)) throw err;
  }
};

// The exams whose DMCs are issued for a class (students see results only then). Before step 54
// is run, every published exam counts (nothing changes for them).
const issuedExamIds = async (examIds, classGroupId) => {
  if (!examIds.length) return new Set();
  try {
    const rows = await DmcIssue.findAll({ where: { exam_id: examIds, class_group_id: classGroupId, status: 'issued' }, attributes: ['exam_id'], raw: true });
    return new Set(rows.map((r) => r.exam_id));
  } catch (err) {
    if (noTable(err)) return new Set(examIds);
    throw err;
  }
};

// ── Certificates ─────────────────────────────────────────────────────────────
const issueContent = async (issue, transaction) => {
  const items = await CardIssueItem.findAll({ where: { issue_id: issue.id }, order: [['id', 'ASC']], transaction });
  return {
    issueId: issue.id, title: issue.title, issueDate: String(issue.issue_date ?? '').slice(0, 10), design: issue.design,
    items: items.map((it) => ({ code: it.code, data: it.data, extra: it.extra_text ?? null })),
  };
};

const findIssue = async (campusId, issueId) => {
  const issue = await CardIssue.findOne({ where: { id: issueId, campus_id: campusId } });
  if (!issue) throw new ApiError(404, 'Issue not found');
  return issue;
};

// null = this kind of card is not signed
const issueSigning = async (campusId, issueOrId, userId = null) => {
  try {
    const issue = typeof issueOrId === 'object' ? issueOrId : await findIssue(campusId, issueOrId);
    if (!SIGNED_KINDS.includes(issue.kind)) return null;
    const withdrawn = issue.status === 'withdrawn';
    const [live, principals, superUser] = await Promise.all([
      withdrawn ? [] : liveOf('card_issue', { card_issue_id: issue.id }),
      holdersOf(issue.campus_id, 'principal'),
      isSuper(userId),
    ]);
    const line = lineOf({ slot: 'principal', live, holders: principals, holderNames: await namesOf(principals), userId, superUser, open: !withdrawn, locked: false });
    return {
      slots: [line],
      complete: Boolean(line.signed),
      withdrawn,
      isSuper: superUser,
      hasMySignature: line.canSign && !superUser ? Boolean(await UserSignature.count({ where: { user_id: userId } })) : null,
      hasCampusStamp: line.canSign ? Boolean(await CampusStamp.count({ where: { campus_id: issue.campus_id } })) : null,
    };
  } catch (err) {
    if (noTable(err)) return null;
    throw err;
  }
};

const signIssue = async (campusId, { issueId, slot, signerUserId = null }, userId) => {
  const issue = await findIssue(campusId, issueId);
  if (!SIGNED_KINDS.includes(issue.kind)) throw new ApiError(422, 'Only certificates are signed');
  if (issue.status === 'withdrawn') throw new ApiError(409, 'This issue is withdrawn');
  const signer = await signerFor({
    campusId, docType: 'card_issue', slot, holders: await holdersOf(campusId, 'principal'), userId,
    superUser: await isSuper(userId), signerUserId, who: 'the Campus Admin (as Principal) of this campus',
  });
  await sequelize.transaction(async (transaction) => {
    const live = await liveOf('card_issue', { card_issue_id: issue.id }, transaction);
    const already = live.find((s) => s.slot === slot);
    if (already) throw new ApiError(409, `Already signed by ${already.signer_name}`);
    await DocSignature.create({
      campus_id: campusId, doc_type: 'card_issue', card_issue_id: issue.id, slot,
      user_id: signer.userId, signer_name: signer.name, applied_by: signer.appliedBy, image: signer.image, stamp: signer.stamp,
      content_hash: sha(await issueContent(issue, transaction)), signed_at: new Date(),
    }, { transaction });
  });
  return issueSigning(campusId, issue, userId);
};

// a certificate changed (re-issued, title, own line) or withdrawn: its signatures are cancelled
const voidIssueSignatures = async (issueId, reason, userId, transaction) => {
  try {
    await DocSignature.update(
      { voided_at: new Date(), voided_by: userId ?? null, void_reason: reason },
      { where: { doc_type: 'card_issue', card_issue_id: issueId, voided_at: null }, transaction },
    );
  } catch (err) {
    if (!noTable(err)) throw err;
  }
};

// the certificate issues that are fully signed (students see a certificate only then)
const issuesSigned = async (issues) => {
  const certs = issues.filter((i) => SIGNED_KINDS.includes(i.kind));
  if (!certs.length) return new Set();
  try {
    const rows = await DocSignature.findAll({ where: { doc_type: 'card_issue', card_issue_id: certs.map((i) => i.id), voided_at: null }, attributes: ['card_issue_id', 'slot'], raw: true });
    return new Set(certs.filter((i) => REQUIRED.card_issue.every((slot) => rows.some((r) => r.card_issue_id === i.id && r.slot === slot))).map((i) => i.id));
  } catch (err) {
    if (noTable(err)) return new Set(certs.map((i) => i.id));
    throw err;
  }
};

// the signer (or the Super Admin who applied it, or any Super Admin) takes a signature back
const withdrawSignature = async (campusId, signatureId, userId) => {
  const s = await DocSignature.findOne({ where: { id: signatureId, campus_id: campusId } });
  if (!s) throw new ApiError(404, 'Signature not found');
  if (s.voided_at) throw new ApiError(409, 'This signature is already cancelled');
  const own = (s.user_id === userId && !s.applied_by) || s.applied_by === userId;
  if (!own && !(await isSuper(userId))) throw new ApiError(403, 'Only the signer (or the Super Admin) can take a signature back');
  if (s.doc_type === 'dmc') {
    const issue = await DmcIssue.findOne({ where: { exam_id: s.exam_id, class_group_id: s.class_group_id } });
    if (issue?.status === 'pending') throw new ApiError(409, 'These DMCs are waiting for approval: send them back first');
    if (issue?.status === 'issued') throw new ApiError(409, 'These DMCs are issued: withdraw the issue first');
  }
  await s.update({ voided_at: new Date(), voided_by: userId, void_reason: own ? 'Taken back by the signer' : 'Taken back by the Super Admin' });
  return s.doc_type === 'dmc'
    ? { dmc: await dmcSigning(campusId, s.exam_id, s.class_group_id, userId) }
    : { certificate: await issueSigning(campusId, s.card_issue_id, userId) };
};

// ── Waiting for you (pop-up + Home) ──────────────────────────────────────────
// What the signed-in person has to sign, issue or approve. A line nobody holds at the campus (no
// Controller, no Principal, no form master in the timetable …) goes to the Super Admin.
const myWaiting = async (userId) => {
  try {
    const superUser = await isSuper(userId);
    // only the roles that sign / issue / approve have anything waiting (students, parents … never)
    const myCampusIds = superUser
      ? (await Campus.findAll({ attributes: ['id'], raw: true })).map((c) => c.id)
      : [...new Set((await UserRoleCampus.findAll({
        where: { user_id: userId, is_active: 1 },
        include: [{ model: Role, as: 'role', where: { name: [...SIGNING_ROLES, ...APPROVER_ROLES] }, attributes: [] }],
        attributes: ['campus_id'], raw: true,
      })).map((r) => r.campus_id))];
    if (!myCampusIds.length) return { items: [] };
    const campuses = await Campus.findAll({ where: { id: myCampusIds }, attributes: ['id', 'name'], order: [['id', 'ASC']] });
    const items = [];
    for (const campus of campuses) {
      const [controllers, approvers, principals] = await Promise.all([
        holdersOf(campus.id, 'exam_controller'), roleHolders(campus.id, APPROVER_ROLES), holdersOf(campus.id, 'principal'),
      ]);
      const mayFor = (holders) => holders.includes(userId) || (superUser && !holders.length);
      const exams = await Exam.findAll({ where: { campus_id: campus.id, status: 'published' }, attributes: ['id', 'name', 'session_id', 'campus_id'] });
      for (const exam of exams) {
        const classIds = [...new Set((await ExamPaper.findAll({ where: { exam_id: exam.id }, attributes: ['class_group_id'], raw: true })).map((p) => p.class_group_id))];
        if (!classIds.length) continue;
        const [issues, live, fm, classes] = await Promise.all([
          DmcIssue.findAll({ where: { exam_id: exam.id } }),
          liveOf('dmc', { exam_id: exam.id }),
          formMastersOf(campus.id, exam.session_id),
          ClassGroup.findAll({ where: { id: classIds }, attributes: ['id', 'name', 'level'], order: [['level', 'ASC'], ['name', 'ASC']] }),
        ]);
        for (const cls of classes) {
          const issue = issues.find((i) => i.class_group_id === cls.id);
          if (issue?.status === 'issued') continue;
          const link = (extra = '') => `/portal/exams/results?campus=${campus.id}&exam=${exam.id}&class=${cls.id}${extra}`;
          const what = `${cls.name}, ${exam.name}`;
          if (issue?.status === 'pending') {
            if (approvers.includes(userId) || superUser) {
              items.push({
                key: `dmc-approve:${exam.id}:${cls.id}:${new Date(issue.requested_at).getTime()}`, kind: 'approve',
                title: `Approve the DMCs of ${what}`, text: 'Signed by the form masters, the Controller of Examinations and the Principal: waiting for approval.',
                link: link(), campusName: campus.name, at: issue.requested_at,
              });
            }
            continue;
          }
          const sections = await classSections(cls.id, exam.session_id);
          if (!sections.length) continue;
          const lines = live.filter((s) => s.class_group_id === cls.id);
          const controllerSigned = lines.some((s) => s.slot === 'exam_controller');
          if (!controllerSigned && mayFor(controllers)) {
            items.push({
              key: `dmc-sign:${exam.id}:${cls.id}:exam_controller`, kind: 'sign', title: `Sign the DMCs of ${what}`,
              text: controllers.length ? 'As Controller of Examinations.' : 'No Controller of Examinations at this campus: sign it for them.',
              link: link(), campusName: campus.name,
            });
          }
          const principalSigned = lines.some((s) => s.slot === 'principal');
          if (!principalSigned && mayFor(principals)) {
            items.push({
              key: `dmc-sign:${exam.id}:${cls.id}:principal`, kind: 'sign', title: `Sign the DMCs of ${what}`,
              text: principals.length ? 'As Principal (Campus Admin), with the school stamp.' : 'No Campus Admin at this campus: sign the Principal line for them.',
              link: link(), campusName: campus.name,
            });
          }
          let allSigned = controllerSigned && principalSigned;
          for (const sec of sections) {
            const signed = lines.some((s) => s.slot === 'form_master' && sameSection(s, sec.id));
            if (!signed) allSigned = false;
            const masters = (fm.get(`${cls.id}-${sec.id}`) ?? []).map((f) => f.userId).filter(Boolean);
            if (!signed && mayFor(masters)) {
              items.push({
                key: `dmc-sign:${exam.id}:${cls.id}:form_master:${sec.id}`, kind: 'sign', title: `Sign the DMCs of ${cls.name} ${sec.name}, ${exam.name}`,
                text: masters.length ? 'As form master of the section.' : 'No form master (Period 1 teacher with an account) for this section: sign it for them.',
                link: link(`&section=${sec.id}`), campusName: campus.name,
              });
            }
          }
          if (allSigned && mayFor(controllers)) {
            items.push({
              key: `dmc-issue:${exam.id}:${cls.id}:${issue?.status ?? 'new'}:${issue?.decided_at ? new Date(issue.decided_at).getTime() : 0}`, kind: 'issue',
              title: `Issue the DMCs of ${what}`,
              text: issue?.status === 'returned' ? `Sent back: ${issue.note}` : 'Every line is signed: issue them for approval.',
              link: link(), campusName: campus.name,
            });
          }
        }
      }
      // certificates waiting for the Principal's signature
      if (mayFor(principals)) {
        const certs = await CardIssue.findAll({ where: { campus_id: campus.id, kind: SIGNED_KINDS, status: { [Op.ne]: 'withdrawn' } }, attributes: ['id', 'kind', 'title', 'createdAt'] });
        const signed = await issuesSigned(certs);
        for (const c of certs.filter((x) => !signed.has(x.id))) {
          items.push({
            key: `cert-sign:${c.id}`, kind: 'sign', title: `Sign the certificate: ${c.title}`,
            text: principals.length ? 'As Principal (Campus Admin). It reaches the student once signed.' : 'No Campus Admin at this campus: sign the Principal line for them.',
            link: `/portal/cards/issued/${c.id}?campus=${campus.id}`, campusName: campus.name, at: c.createdAt,
          });
        }
      }
    }
    return { items };
  } catch (err) {
    if (noTable(err)) return { items: [] };
    throw err;
  }
};

// ── Public check (QR) ────────────────────────────────────────────────────────
const signedBy = (live) => live.map((s) => ({ title: SLOTS[s.slot]?.title ?? s.slot, name: s.signer_name, at: s.signed_at, appliedBySuper: Boolean(s.applied_by) }));

// a certificate's signing for the check page: 'unsigned' when not (or no longer) fully signed
const certificateCheck = async (issue) => {
  if (!SIGNED_KINDS.includes(issue.kind)) return null;
  try {
    const live = issue.status === 'withdrawn' ? [] : await liveOf('card_issue', { card_issue_id: issue.id });
    const complete = REQUIRED.card_issue.every((slot) => live.some((s) => s.slot === slot));
    return { complete, signedBy: signedBy(live) };
  } catch (err) {
    if (noTable(err)) return null;
    throw err;
  }
};

// a DMC check number: the result as issued, and whether it still stands. null = no such number.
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
  const signed = JSON.parse(row.snapshot);
  const published = exam?.status === 'published';
  let issue = null;
  let all = [];
  let now = null;
  if (published) {
    [issue, all] = await Promise.all([
      DmcIssue.findOne({ where: { exam_id: row.exam_id, class_group_id: row.class_group_id } }),
      liveOf('dmc', { exam_id: row.exam_id, class_group_id: row.class_group_id }),
    ]);
    now = (await classSnapshots(exam, row.class_group_id)).find((s) => s.enrollmentId === row.enrollment_id) ?? null;
  }
  // the student's own section's form master + the Controller + the Principal
  const live = all.filter((s) => s.slot !== 'form_master' || (now && sameSection(s, now.sectionId)));
  let state = issue?.status === 'issued' ? 'valid' : 'cancelled';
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
    signedBy: signedBy(live),
  };
};

module.exports = {
  SLOTS, REQUIRED, SIGNED_KINDS,
  mySignature, saveMySignature, removeMySignature, userSignature, saveUserSignature, removeUserSignature, signatureOptions,
  campusStamp, saveStamp, removeStamp,
  dmcSigning, printSigning, signDmc, issueDmc, decideDmc, withdrawDmcIssue, voidDmcSignatures, classSnapshots, issuedExamIds,
  issueSigning, signIssue, voidIssueSignatures, issuesSigned, withdrawSignature,
  myWaiting, certificateCheck, verifyDmc, sha,
};
