// Digital signatures on DMCs and certificates (Dec 2026, step 52).
//
// - A signer (whoever holds the Principal / Exam Controller ROLE at the campus: "by role only")
//   keeps their own signature (Settings → My signature): a PNG, stored in the database, never a
//   public file.
// - DMCs are signed per exam + class (all sections) once the results are PUBLISHED: Controller of
//   Examinations + Principal. Certificates (card kind 'certificate') per issue: Principal.
// - Signing copies the picture onto the signature row and stores a SHA-256 fingerprint of what was
//   signed. Unpublishing the results, re-issuing / changing / withdrawing a certificate cancels the
//   signatures (voided, never deleted); the signer may also take their own signature back.
// - When every signer of a class has signed, each DMC gets a check number (dmc_codes, with the
//   result as it was signed); its QR code opens /verify/<code>, which shows the signed result and
//   says Valid / Cancelled / Changed (the result no longer matches what was signed).
const crypto = require('crypto');
const { Op } = require('sequelize');
const {
  sequelize, UserSignature, DocSignature, DmcCode, UserRoleCampus, Role, User, Exam, CardIssue, CardIssueItem,
  Campus, Student, CampusStamp,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { ROLES } = require('../../../constants/roles');

const SLOTS = {
  exam_controller: { role: ROLES.EXAM_CONTROLLER, title: 'Controller of Examinations' },
  principal: { role: ROLES.PRINCIPAL, title: 'Principal' },
};
// who must sign, in the order the lines are printed
const REQUIRED = { dmc: ['exam_controller', 'principal'], card_issue: ['principal'] };
// card kinds that are signed (ID cards are not)
const SIGNED_KINDS = ['certificate'];
const SIGNING_ROLES = Object.values(SLOTS).map((s) => s.role);

const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') : '');
const noTable = (err) => err?.original?.code === 'ER_NO_SUCH_TABLE' || err?.parent?.code === 'ER_NO_SUCH_TABLE';

// JSON with sorted keys, so the same content always gives the same fingerprint
const stable = (v) => {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
};
const sha = (v) => crypto.createHash('sha256').update(stable(v)).digest('hex');

// ── Who may sign ─────────────────────────────────────────────────────────────
const holdersOf = async (campusId, slot) => {
  const rows = await UserRoleCampus.findAll({
    where: { campus_id: campusId, is_active: 1 },
    include: [{ model: Role, as: 'role', where: { name: SLOTS[slot].role }, attributes: [] }],
    attributes: ['user_id'],
  });
  return [...new Set(rows.map((r) => r.user_id))];
};

// does the account hold a signing role at any campus (Settings shows "My signature")
const isSigner = async (userId) => (await UserRoleCampus.count({
  where: { user_id: userId, is_active: 1 },
  include: [{ model: Role, as: 'role', where: { name: SIGNING_ROLES }, attributes: [] }],
})) > 0;

// ── My signature ─────────────────────────────────────────────────────────────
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

// the campuses where the account is the Principal (they keep that campus's school stamp)
const principalCampuses = async (userId) => {
  const rows = await UserRoleCampus.findAll({
    where: { user_id: userId, is_active: 1 },
    include: [
      { model: Role, as: 'role', where: { name: ROLES.PRINCIPAL }, attributes: [] },
      { model: Campus, as: 'campus', attributes: ['id', 'name'] },
    ],
    attributes: ['campus_id'],
  });
  return [...new Map(rows.map((r) => [r.campus_id, { id: r.campus_id, name: r.campus?.name ?? '' }])).values()];
};

const mySignature = async (userId) => {
  const [row, signer, campuses] = await Promise.all([UserSignature.findOne({ where: { user_id: userId } }), isSigner(userId), principalCampuses(userId)]);
  const stamps = campuses.length ? await CampusStamp.findAll({ where: { campus_id: campuses.map((c) => c.id) } }) : [];
  return {
    image: row?.image ?? null,
    updatedAt: row?.updatedAt ?? null,
    isSigner: signer,
    // the school stamp of each campus where this account is the Principal (step 53)
    stamps: campuses.map((c) => ({ campusId: c.id, campusName: c.name, image: stamps.find((x) => x.campus_id === c.id)?.image ?? null })),
  };
};

// the school stamp of a campus: only its Principal uploads / removes it; printed next to the
// Principal's signature on what they sign from then on (signed documents keep their copy)
const assertPrincipalOf = async (userId, campusId) => {
  if (!(await holdersOf(campusId, 'principal')).includes(userId)) throw new ApiError(403, 'Only the Principal of this campus keeps its school stamp');
};
const saveStamp = async (userId, campusId, image) => {
  await assertPrincipalOf(userId, campusId);
  const clean = checkImage(image);
  const row = await CampusStamp.findOne({ where: { campus_id: campusId } });
  if (row) await row.update({ image: clean, updated_by: userId });
  else await CampusStamp.create({ campus_id: campusId, image: clean, updated_by: userId });
  return mySignature(userId);
};
const removeStamp = async (userId, campusId) => {
  await assertPrincipalOf(userId, campusId);
  await CampusStamp.destroy({ where: { campus_id: campusId } });
  return mySignature(userId);
};

const saveMySignature = async (userId, image) => {
  if (!(await isSigner(userId))) throw new ApiError(403, 'Only the Principal or the Controller of Examinations keeps a signature here');
  const clean = checkImage(image);
  const row = await UserSignature.findOne({ where: { user_id: userId } });
  if (row) await row.update({ image: clean });
  else await UserSignature.create({ user_id: userId, image: clean });
  return mySignature(userId);
};

// removing it never touches documents already signed (they keep their copy)
const removeMySignature = async (userId) => {
  await UserSignature.destroy({ where: { user_id: userId } });
  return mySignature(userId);
};

// ── Signing state of a document ──────────────────────────────────────────────
const liveOf = (docType, where, transaction) => DocSignature.findAll({
  where: { ...where, doc_type: docType, voided_at: null }, order: [['signed_at', 'ASC']], transaction,
});

const stateOf = async (docType, campusId, live, userId) => {
  const slots = [];
  for (const slot of REQUIRED[docType]) {
    const s = live.find((x) => x.slot === slot);
    const holders = await holdersOf(campusId, slot);
    slots.push({
      slot,
      title: SLOTS[slot].title,
      signed: s ? { id: s.id, name: s.signer_name, at: s.signed_at, image: s.image, stamp: s.stamp ?? null, mine: Boolean(userId) && s.user_id === userId } : null,
      holders: holders.length,
      canSign: !s && Boolean(userId) && holders.includes(userId),
    });
  }
  const mine = userId && slots.some((s) => s.canSign) ? Boolean(await UserSignature.count({ where: { user_id: userId } })) : null;
  // the Principal about to sign: is there a school stamp to go with it
  const stamp = userId && slots.some((s) => s.canSign && s.slot === 'principal') ? Boolean(await CampusStamp.count({ where: { campus_id: campusId } })) : null;
  return { slots, complete: slots.every((s) => s.signed), hasMySignature: mine, hasCampusStamp: stamp };
};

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

// the signing of one class of one exam: who signed, who still has to, the check numbers once complete
const dmcSigning = async (campusId, examId, classGroupId, userId = null, enrollmentIds = null) => {
  try {
    const exam = await findExam(campusId, examId);
    const live = exam.status === 'published' ? await liveOf('dmc', { exam_id: exam.id, class_group_id: classGroupId }) : [];
    const state = await stateOf('dmc', campusId, live, userId);
    let codes = {};
    if (state.complete) {
      const rows = await DmcCode.findAll({
        where: { exam_id: exam.id, class_group_id: classGroupId, ...(enrollmentIds ? { enrollment_id: enrollmentIds } : {}) },
        attributes: ['enrollment_id', 'code'],
      });
      codes = Object.fromEntries(rows.map((r) => [r.enrollment_id, r.code]));
    }
    return { ...state, published: exam.status === 'published', codes };
  } catch (err) {
    if (noTable(err)) return null; // step 52 not run yet: no signing
    throw err;
  }
};

const signerReady = async (campusId, slot, userId, docType) => {
  if (!REQUIRED[docType].includes(slot)) throw new ApiError(422, 'Unknown signature line');
  if (!(await holdersOf(campusId, slot)).includes(userId)) {
    throw new ApiError(403, `Only the ${SLOTS[slot].title} of this campus signs on this line`);
  }
  const sig = await UserSignature.findOne({ where: { user_id: userId } });
  if (!sig) throw new ApiError(422, 'Add your signature first: Settings → My signature');
  const user = await User.findByPk(userId, { attributes: ['id', 'first_name', 'last_name', 'gender'] });
  // the Principal's signature carries the campus's school stamp (step 53)
  const stamp = slot === 'principal' ? (await CampusStamp.findOne({ where: { campus_id: campusId } }))?.image ?? null : null;
  return { image: sig.image, stamp, name: userName(user) || 'Signer' };
};

const signDmc = async (campusId, { examId, classGroupId, slot }, userId) => {
  const exam = await findExam(campusId, examId);
  if (exam.status !== 'published') throw new ApiError(409, 'DMCs are signed after the results are published');
  const signer = await signerReady(campusId, slot, userId, 'dmc');
  const snaps = await classSnapshots(exam, classGroupId);
  if (!snaps.length) throw new ApiError(422, 'No students in this class');
  await sequelize.transaction(async (transaction) => {
    const live = await liveOf('dmc', { exam_id: exam.id, class_group_id: classGroupId }, transaction);
    const already = live.find((s) => s.slot === slot);
    if (already) throw new ApiError(409, `Already signed by ${already.signer_name}`);
    const now = new Date();
    await DocSignature.create({
      campus_id: campusId, doc_type: 'dmc', exam_id: exam.id, class_group_id: classGroupId, slot,
      user_id: userId, signer_name: signer.name, image: signer.image, stamp: signer.stamp, content_hash: sha(snaps), signed_at: now,
    }, { transaction });
    // the check numbers (kept when the class is signed again) with the result as it is signed now
    const have = await DmcCode.findAll({ where: { exam_id: exam.id, enrollment_id: snaps.map((s) => s.enrollmentId) }, transaction });
    const byEnrollment = new Map(have.map((c) => [c.enrollment_id, c]));
    const need = snaps.filter((s) => !byEnrollment.has(s.enrollmentId));
    const codes = need.length ? await freshCodes(need.length, transaction) : [];
    for (const s of snaps) {
      const row = byEnrollment.get(s.enrollmentId);
      const patch = { class_group_id: classGroupId, snapshot: JSON.stringify(s), content_hash: sha(s), signed_at: now };
      if (row) await row.update(patch, { transaction });
      else await DmcCode.create({ ...patch, code: codes.shift(), exam_id: exam.id, enrollment_id: s.enrollmentId }, { transaction });
    }
  });
  return dmcSigning(campusId, exam.id, classGroupId, userId);
};

// unpublishing the results cancels every signature of the exam
const voidDmcSignatures = async (examId, reason, userId, transaction) => {
  try {
    await DocSignature.update(
      { voided_at: new Date(), voided_by: userId ?? null, void_reason: reason },
      { where: { doc_type: 'dmc', exam_id: examId, voided_at: null }, transaction },
    );
  } catch (err) {
    if (!noTable(err)) throw err;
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
    const live = issue.status === 'withdrawn' ? [] : await liveOf('card_issue', { card_issue_id: issue.id });
    return { ...(await stateOf('card_issue', issue.campus_id, live, userId)), withdrawn: issue.status === 'withdrawn' };
  } catch (err) {
    if (noTable(err)) return null;
    throw err;
  }
};

const signIssue = async (campusId, { issueId, slot }, userId) => {
  const issue = await findIssue(campusId, issueId);
  if (!SIGNED_KINDS.includes(issue.kind)) throw new ApiError(422, 'Only certificates are signed');
  if (issue.status === 'withdrawn') throw new ApiError(409, 'This issue is withdrawn');
  const signer = await signerReady(campusId, slot, userId, 'card_issue');
  await sequelize.transaction(async (transaction) => {
    const live = await liveOf('card_issue', { card_issue_id: issue.id }, transaction);
    const already = live.find((s) => s.slot === slot);
    if (already) throw new ApiError(409, `Already signed by ${already.signer_name}`);
    await DocSignature.create({
      campus_id: campusId, doc_type: 'card_issue', card_issue_id: issue.id, slot,
      user_id: userId, signer_name: signer.name, image: signer.image, stamp: signer.stamp,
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

// the signer takes their own signature back (the line is empty again on new prints)
const withdrawSignature = async (campusId, signatureId, userId) => {
  const s = await DocSignature.findOne({ where: { id: signatureId, campus_id: campusId } });
  if (!s) throw new ApiError(404, 'Signature not found');
  if (s.voided_at) throw new ApiError(409, 'This signature is already cancelled');
  if (s.user_id !== userId) throw new ApiError(403, 'Only the signer can take a signature back');
  await s.update({ voided_at: new Date(), voided_by: userId, void_reason: 'Taken back by the signer' });
  return s.doc_type === 'dmc'
    ? { dmc: await dmcSigning(campusId, s.exam_id, s.class_group_id, userId) }
    : { certificate: await issueSigning(campusId, s.card_issue_id, userId) };
};

// ── Public check (QR) ────────────────────────────────────────────────────────
const signedBy = (live) => live.map((s) => ({ title: SLOTS[s.slot]?.title ?? s.slot, name: s.signer_name, at: s.signed_at }));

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

// a DMC check number: the result as signed, and whether it still stands. null = no such number.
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
  const live = exam?.status === 'published' ? await liveOf('dmc', { exam_id: row.exam_id, class_group_id: row.class_group_id }) : [];
  const complete = REQUIRED.dmc.every((slot) => live.some((s) => s.slot === slot));
  let state = complete ? 'valid' : 'cancelled';
  if (state === 'valid') {
    const now = (await classSnapshots(exam, row.class_group_id)).find((s) => s.enrollmentId === row.enrollment_id);
    if (!now || sha(now) !== row.content_hash) state = 'changed';
  }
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
  mySignature, saveMySignature, removeMySignature, saveStamp, removeStamp,
  dmcSigning, signDmc, voidDmcSignatures, classSnapshots,
  issueSigning, signIssue, voidIssueSignatures, withdrawSignature,
  certificateCheck, verifyDmc, sha,
};
