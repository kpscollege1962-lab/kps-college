const { Op } = require('sequelize');
const {
  sequelize, EntryTest, EntryTestPaper, EntryTestApplicant, EntryTestMark,
  ClassGroup, Section, Subject, AcademicSession, Student,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');
const { uploadBufferToCloudinary, deleteFromCloudinary } = require('../../../utils/cloudinaryUpload');
const { addOtherIncome, voidTxn, defaultAccount } = require('../../finance/services/ledger.service');
const { createStudent } = require('../../students/services/students.service');
const { copyPhotoTo } = require('../../../utils/personPhoto');
const { localToday } = require('../../rota/utils/localDate');

// Admission (entry) tests: a test per campus + session (open -> closed -> declared), subjects per
// class, applicants (form no, roll no, fee into the cash book), marks, merit list, and "Admit"
// which creates the Student + Enrollment from the applicant.

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const round2 = (n) => Math.round(n * 100) / 100;
const day = (d) => (d ? String(d).slice(0, 10) : null);
const pad = (n, w = 4) => String(n).padStart(w, '0');
const PHOTO_FOLDER = 'admissions/applicants';

const passMarksOf = (paper, test) => (num(paper.pass_marks) !== null
  ? num(paper.pass_marks)
  : Math.ceil(round2((num(paper.total_marks) * num(test.pass_percent)) / 100)));

const testDto = (t, extra = {}) => ({
  id: t.id,
  campusId: t.campus_id,
  sessionId: t.session_id,
  sessionName: t.session?.name ?? null,
  name: t.name,
  testDate: day(t.test_date),
  startTime: t.start_time ? String(t.start_time).slice(0, 5) : null,
  venue: t.venue,
  feeAmount: num(t.fee_amount),
  passPercent: num(t.pass_percent),
  instructions: t.instructions,
  status: t.status,
  declaredAt: t.declared_at,
  ...extra,
});

const findTest = async (campusId, testId) => {
  const t = await EntryTest.findOne({ where: { id: testId, campus_id: campusId }, include: [{ model: AcademicSession, as: 'session', attributes: ['id', 'name', 'status'] }] });
  if (!t) throw new ApiError(404, 'Entry test not found');
  return t;
};

// Sessions an admission can be for: upcoming or active.
const admissionSessions = () => AcademicSession.findAll({ where: { status: ['upcoming', 'active'] }, order: [['start_date', 'ASC']] });

// ── Tests ────────────────────────────────────────────────────────────────────

const listTests = async (campusId) => {
  const tests = await EntryTest.findAll({
    where: { campus_id: campusId },
    include: [{ model: AcademicSession, as: 'session', attributes: ['id', 'name', 'status'] }],
    order: [['test_date', 'DESC'], ['id', 'DESC']],
  });
  const counts = tests.length ? await EntryTestApplicant.findAll({
    where: { entry_test_id: tests.map((t) => t.id) },
    attributes: ['entry_test_id', 'decision', [sequelize.fn('COUNT', sequelize.col('id')), 'n']],
    group: ['entry_test_id', 'decision'],
    raw: true,
  }) : [];
  const sessions = await admissionSessions();
  return {
    sessions: sessions.map((s) => ({ id: s.id, name: s.name, status: s.status })),
    tests: tests.map((t) => {
      const mine = counts.filter((c) => c.entry_test_id === t.id);
      return testDto(t, {
        applicants: mine.reduce((a, c) => a + Number(c.n), 0),
        admitted: Number(mine.find((c) => c.decision === 'admitted')?.n ?? 0),
      });
    }),
  };
};

const testFields = (d) => {
  const out = {};
  if (d.name !== undefined) out.name = d.name.trim();
  if (d.testDate !== undefined) out.test_date = d.testDate || null;
  if (d.startTime !== undefined) out.start_time = d.startTime || null;
  if (d.venue !== undefined) out.venue = d.venue?.trim() || null;
  if (d.feeAmount !== undefined) out.fee_amount = d.feeAmount || 0;
  if (d.passPercent !== undefined) out.pass_percent = d.passPercent;
  if (d.instructions !== undefined) out.instructions = d.instructions?.trim() || null;
  return out;
};

const createTest = async (campusId, userId, d) => {
  const session = await AcademicSession.findByPk(d.sessionId);
  if (!session || !['upcoming', 'active'].includes(session.status)) throw new ApiError(422, 'Choose an upcoming or active session (the one the children will join)');
  const t = await EntryTest.create({ campus_id: campusId, session_id: session.id, ...testFields(d), status: 'open', created_by: userId });
  return testDto(await findTest(campusId, t.id));
};

const updateTest = async (campusId, testId, d) => {
  const t = await findTest(campusId, testId);
  await t.update(testFields(d));
  return testDto(t);
};

const setStatus = async (campusId, testId, status) => {
  const t = await findTest(campusId, testId);
  if (status === 'declared') {
    const pending = await pendingMarksCount(t);
    if (pending) throw new ApiError(409, `${pending} applicant(s) have no marks yet: enter their marks or mark them absent`);
  }
  const was = t.status;
  await t.update({ status, declared_at: status === 'declared' ? new Date() : null });
  if (status === 'declared' && was !== 'declared') tell('entryResults', t.id);
  if (was === 'declared' && status !== 'declared') tell('entryTakenBack', t.id);
  return testDto(t);
};

const deleteTest = async (campusId, testId) => {
  const t = await findTest(campusId, testId);
  if (await EntryTestApplicant.count({ where: { entry_test_id: t.id } })) throw new ApiError(409, 'This test has applicants: it cannot be deleted');
  await t.destroy();
};

// The test with the classes of its session, each with its subjects (papers).
const getTest = async (campusId, testId) => {
  const t = await findTest(campusId, testId);
  const [classes, papers, counts] = await Promise.all([
    ClassGroup.findAll({
      where: { campus_id: campusId, session_id: t.session_id },
      include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }],
      order: [['level', 'ASC'], ['name', 'ASC']],
    }),
    EntryTestPaper.findAll({ where: { entry_test_id: t.id }, include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }], order: [['id', 'ASC']] }),
    EntryTestApplicant.findAll({ where: { entry_test_id: t.id }, attributes: ['class_group_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['class_group_id'], raw: true }),
  ]);
  const countOf = new Map(counts.map((c) => [c.class_group_id, Number(c.n)]));
  return testDto(t, {
    classes: classes.map((c) => ({
      id: c.id,
      name: c.name,
      level: c.level,
      sections: c.sections.filter((s) => s.name !== null).map((s) => ({ id: s.id, name: s.name })),
      applicants: countOf.get(c.id) ?? 0,
      papers: papers.filter((p) => p.class_group_id === c.id).map((p) => ({
        id: p.id, subjectId: p.subject_id, subject: p.subject?.name, totalMarks: num(p.total_marks),
        passMarks: num(p.pass_marks), effectivePassMarks: passMarksOf(p, t),
      })),
    })),
  });
};

const saveClassPapers = async (campusId, testId, classGroupId, papers) => {
  const t = await findTest(campusId, testId);
  if (t.status === 'declared') throw new ApiError(409, 'The result is declared: the subjects cannot change');
  const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: campusId, session_id: t.session_id } });
  if (!cls) throw new ApiError(404, 'Class not found in this test\'s session');
  const ids = papers.map((p) => p.subjectId);
  if (new Set(ids).size !== ids.length) throw new ApiError(422, 'A subject appears twice');
  for (const p of papers) {
    if (!(Number(p.totalMarks) > 0)) throw new ApiError(422, 'Total marks must be more than 0');
    if (p.passMarks !== null && p.passMarks !== undefined && (p.passMarks < 0 || p.passMarks > p.totalMarks)) throw new ApiError(422, 'Pass marks must be between 0 and the total');
  }
  if (ids.length && (await Subject.count({ where: { id: ids } })) !== ids.length) throw new ApiError(422, 'Unknown subject');
  await sequelize.transaction(async (transaction) => {
    const existing = await EntryTestPaper.findAll({ where: { entry_test_id: t.id, class_group_id: classGroupId }, transaction });
    for (const old of existing.filter((e) => !ids.includes(e.subject_id))) {
      if (await EntryTestMark.count({ where: { entry_test_paper_id: old.id, marks: { [Op.ne]: null } }, transaction })) {
        throw new ApiError(409, 'A subject that already has marks cannot be removed');
      }
      await old.destroy({ transaction });
    }
    for (const p of papers) {
      const row = existing.find((e) => e.subject_id === p.subjectId);
      const values = { total_marks: p.totalMarks, pass_marks: p.passMarks ?? null };
      if (row) await row.update(values, { transaction });
      else await EntryTestPaper.create({ ...values, entry_test_id: t.id, class_group_id: classGroupId, subject_id: p.subjectId }, { transaction });
    }
  });
  return getTest(campusId, testId);
};

// ── Applicants ───────────────────────────────────────────────────────────────

const applicantDto = (a, extra = {}) => ({
  id: a.id,
  formNo: a.form_no,
  rollNo: a.roll_no,
  classGroupId: a.class_group_id,
  className: a.classGroup?.name ?? null,
  level: a.classGroup?.level ?? null,
  fullName: a.full_name,
  fatherName: a.father_name,
  gender: a.gender,
  dateOfBirth: day(a.date_of_birth),
  bFormNo: a.b_form_no,
  fatherCnic: a.father_cnic,
  phone: a.phone,
  address: a.address,
  previousSchool: a.previous_school,
  previousClass: a.previous_class,
  photoUrl: a.photo_url,
  absent: a.absent,
  decision: a.decision,
  decisionNote: a.decision_note,
  admittedStudentId: a.admitted_student_id,
  admittedGrNo: a.admittedStudent?.gr_no ?? null,
  admittedAt: a.admitted_at,
  feePaid: Boolean(a.fee_paid_at),
  feePaidAt: a.fee_paid_at,
  remarks: a.remarks,
  createdAt: a.createdAt,
  ...extra,
});

const APPLICANT_INCLUDE = [
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
  { model: Student, as: 'admittedStudent', attributes: ['id', 'gr_no', 'full_name', 'gender'] },
];

const listApplicants = async (campusId, testId, { classGroupId, decision, q } = {}) => {
  const t = await findTest(campusId, testId);
  const where = { entry_test_id: t.id };
  if (classGroupId) where.class_group_id = classGroupId;
  if (decision) where.decision = decision;
  if (q) {
    where[Op.or] = [
      { full_name: { [Op.like]: `%${q}%` } }, { father_name: { [Op.like]: `%${q}%` } },
      { form_no: { [Op.like]: `%${q}%` } }, { roll_no: { [Op.like]: `%${q}%` } }, { phone: { [Op.like]: `%${q}%` } },
    ];
  }
  const rows = await EntryTestApplicant.findAll({
    where, include: APPLICANT_INCLUDE,
    order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], ['form_no', 'ASC']],
  });
  return { test: testDto(t), applicants: rows.map((a) => applicantDto(a)) };
};

const applicantFields = (d) => {
  const map = {
    fullName: 'full_name', fatherName: 'father_name', gender: 'gender', dateOfBirth: 'date_of_birth', bFormNo: 'b_form_no',
    fatherCnic: 'father_cnic', phone: 'phone', address: 'address', previousSchool: 'previous_school', previousClass: 'previous_class',
    remarks: 'remarks',
  };
  const out = {};
  for (const [k, col] of Object.entries(map)) {
    if (d[k] === undefined) continue;
    const v = typeof d[k] === 'string' ? d[k].trim() : d[k];
    out[col] = v === '' ? null : v;
  }
  if (out.full_name === null) throw new ApiError(422, "Write the applicant's name");
  return out;
};

const uploadPhoto = async (file) => {
  if (!file) return null;
  if (!/^image\//.test(file.mimetype)) throw new ApiError(422, 'The photo must be an image (JPG, PNG, WebP)');
  try {
    return await uploadBufferToCloudinary(file.buffer, PHOTO_FOLDER);
  } catch (err) {
    console.error('[entry-tests] photo upload failed:', err?.message ?? err);
    throw new ApiError(502, 'The photo could not be uploaded right now. Please try again.');
  }
};

const assertClassInTest = async (t, classGroupId) => {
  const cls = await ClassGroup.findOne({ where: { id: classGroupId, campus_id: t.campus_id, session_id: t.session_id } });
  if (!cls) throw new ApiError(422, 'Choose a class of the session this test is for');
  return cls;
};

const createApplicant = async (campusId, testId, userId, d, file) => {
  const t = await findTest(campusId, testId);
  if (t.status !== 'open') throw new ApiError(409, 'Registration for this test is closed');
  const classGroupId = Number(d.classGroupId);
  await assertClassInTest(t, classGroupId);
  const values = applicantFields(d);
  if (!values.full_name) throw new ApiError(422, "Write the applicant's name");
  const photo = await uploadPhoto(file);
  const row = await sequelize.transaction(async (transaction) => {
    const last = await EntryTestApplicant.findOne({ where: { entry_test_id: t.id }, order: [['id', 'DESC']], transaction, lock: transaction.LOCK.UPDATE });
    const next = (Number(last?.form_no) || 0) + 1;
    return EntryTestApplicant.create({
      ...values, entry_test_id: t.id, class_group_id: classGroupId, form_no: pad(next),
      photo_url: photo?.secure_url ?? null, photo_public_id: photo?.public_id ?? null, created_by: userId,
    }, { transaction });
  });
  return applicantDto(await EntryTestApplicant.findByPk(row.id, { include: APPLICANT_INCLUDE }));
};

const findApplicant = async (t, applicantId) => {
  const a = await EntryTestApplicant.findOne({ where: { id: applicantId, entry_test_id: t.id }, include: APPLICANT_INCLUDE });
  if (!a) throw new ApiError(404, 'Applicant not found');
  return a;
};

const updateApplicant = async (campusId, testId, applicantId, d, file) => {
  const t = await findTest(campusId, testId);
  const a = await findApplicant(t, applicantId);
  if (a.decision === 'admitted') throw new ApiError(409, 'Already admitted: change the details on the student\'s profile');
  const values = applicantFields(d);
  if (d.classGroupId !== undefined && Number(d.classGroupId) !== a.class_group_id) {
    if (await EntryTestMark.count({ where: { applicant_id: a.id, marks: { [Op.ne]: null } } })) throw new ApiError(409, 'Marks are entered: the class cannot change');
    await assertClassInTest(t, Number(d.classGroupId));
    values.class_group_id = Number(d.classGroupId);
  }
  const photo = await uploadPhoto(file);
  const oldPhoto = photo ? a.photo_public_id : null;
  await a.update({ ...values, ...(photo ? { photo_url: photo.secure_url, photo_public_id: photo.public_id } : {}) });
  if (oldPhoto) await deleteFromCloudinary(oldPhoto);
  return applicantDto(await findApplicant(t, a.id));
};

const deleteApplicant = async (campusId, testId, applicantId) => {
  const t = await findTest(campusId, testId);
  const a = await findApplicant(t, applicantId);
  if (a.decision === 'admitted') throw new ApiError(409, 'Already admitted: cannot be deleted');
  if (a.fee_paid_at) throw new ApiError(409, 'The test fee is received: take it back first');
  if (await EntryTestMark.count({ where: { applicant_id: a.id, marks: { [Op.ne]: null } } })) throw new ApiError(409, 'Marks are entered: cannot be deleted');
  const photo = a.photo_public_id;
  await a.destroy();
  if (photo) await deleteFromCloudinary(photo);
};

// Test fee -> "Other income" in the campus cash book (or the chosen account).
const receiveFee = async (campusId, testId, applicantId, userId, { accountId }) => {
  const t = await findTest(campusId, testId);
  const a = await findApplicant(t, applicantId);
  if (a.fee_paid_at) throw new ApiError(409, 'The fee is already received');
  const amount = num(t.fee_amount);
  if (!(amount > 0)) throw new ApiError(422, 'This test has no fee');
  // the income and the "fee paid" mark in ONE transaction, the applicant row locked (a double click
  // cannot take the fee twice)
  await sequelize.transaction(async (transaction) => {
    const locked = await EntryTestApplicant.findOne({ where: { id: a.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (locked.fee_paid_at) throw new ApiError(409, 'The fee is already received');
    const account = accountId ? { id: accountId } : await defaultAccount(campusId, 'cash', transaction);
    const txnId = await addOtherIncome({
      campusId, accountId: account.id, date: localToday(), amount, category: 'Admission test fee',
      description: `${t.name}: form ${a.form_no}, ${a.getDataValue('full_name')}`, referenceNo: `ET-${t.id}-${a.form_no}`, userId, transaction,
    });
    await locked.update({ fee_paid_at: new Date(), fee_txn_id: txnId, fee_received_by: userId }, { transaction });
  });
  return applicantDto(await findApplicant(t, a.id));
};

const undoFee = async (campusId, testId, applicantId, userId, { reason }) => {
  const t = await findTest(campusId, testId);
  const a = await findApplicant(t, applicantId);
  // voiding the income and clearing the mark together (one transaction)
  await sequelize.transaction(async (transaction) => {
    const locked = await EntryTestApplicant.findOne({ where: { id: a.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!locked.fee_paid_at) throw new ApiError(409, 'No fee was received');
    if (locked.fee_txn_id) await voidTxn({ campusId, txnId: locked.fee_txn_id, reason: reason?.trim() || 'Admission test fee taken back', userId, transaction });
    await locked.update({ fee_paid_at: null, fee_txn_id: null, fee_received_by: null }, { transaction });
  });
  return applicantDto(await findApplicant(t, a.id));
};

// Roll numbers: by class level, then form number. Keep the given ones unless `overwrite`.
const generateRollNumbers = async (campusId, testId, { overwrite = false, start = 1 } = {}) => {
  const t = await findTest(campusId, testId);
  const rows = await EntryTestApplicant.findAll({
    where: { entry_test_id: t.id },
    include: [{ model: ClassGroup, as: 'classGroup', attributes: ['id', 'level'] }],
    order: [[{ model: ClassGroup, as: 'classGroup' }, 'level', 'ASC'], ['form_no', 'ASC']],
  });
  const taken = new Set(overwrite ? [] : rows.map((r) => r.roll_no).filter(Boolean));
  let n = Number(start) || 1;
  let made = 0;
  await sequelize.transaction(async (transaction) => {
    for (const r of rows) {
      if (r.roll_no && !overwrite) continue;
      let roll;
      do { roll = pad(n, 3); n += 1; } while (taken.has(roll));
      taken.add(roll);
      await r.update({ roll_no: roll }, { transaction });
      made += 1;
    }
  });
  if (made) tell('entryRolls', t.id);
  return { made };
};

// ── Marks and the merit list ─────────────────────────────────────────────────

const pendingMarksCount = async (t) => {
  const [rows] = await sequelize.query(
    `SELECT COUNT(*) AS n FROM entry_test_applicants a
      WHERE a.entry_test_id = :id AND a.absent = 0
        AND EXISTS (SELECT 1 FROM entry_test_papers p WHERE p.entry_test_id = a.entry_test_id AND p.class_group_id = a.class_group_id
          AND NOT EXISTS (SELECT 1 FROM entry_test_marks m WHERE m.applicant_id = a.id AND m.entry_test_paper_id = p.id AND m.marks IS NOT NULL))`,
    { replacements: { id: t.id } },
  );
  return Number(rows[0].n);
};

// Applicants of one class with their marks, computed result and position (by %, then marks;
// ties share; absent applicants and those failing get no position).
const classResults = async (t, classGroupId) => {
  const [papers, applicants] = await Promise.all([
    EntryTestPaper.findAll({ where: { entry_test_id: t.id, class_group_id: classGroupId }, include: [{ model: Subject, as: 'subject', attributes: ['id', 'name'] }], order: [['id', 'ASC']] }),
    EntryTestApplicant.findAll({ where: { entry_test_id: t.id, class_group_id: classGroupId }, include: APPLICANT_INCLUDE, order: [['roll_no', 'ASC'], ['form_no', 'ASC']] }),
  ]);
  const marks = applicants.length && papers.length
    ? await EntryTestMark.findAll({ where: { applicant_id: applicants.map((a) => a.id), entry_test_paper_id: papers.map((p) => p.id) } })
    : [];
  const markOf = new Map(marks.map((m) => [`${m.applicant_id}-${m.entry_test_paper_id}`, num(m.marks)]));
  const paperInfo = papers.map((p) => ({ id: p.id, subjectId: p.subject_id, subject: p.subject?.name, totalMarks: num(p.total_marks), passMarks: passMarksOf(p, t) }));
  const max = paperInfo.reduce((a, p) => a + p.totalMarks, 0);
  const rows = applicants.map((a) => {
    const subjects = paperInfo.map((p) => {
      const v = markOf.get(`${a.id}-${p.id}`) ?? null;
      return { paperId: p.id, subject: p.subject, totalMarks: p.totalMarks, passMarks: p.passMarks, marks: v, passed: v === null ? null : v >= p.passMarks };
    });
    const pending = !a.absent && subjects.some((s) => s.marks === null);
    const obtained = round2(subjects.reduce((s, x) => s + (x.marks ?? 0), 0));
    const percent = max ? round2((obtained / max) * 100) : 0;
    const result = a.absent ? 'absent' : pending ? 'pending' : (percent >= num(t.pass_percent) && subjects.every((s) => s.passed)) ? 'pass' : 'fail';
    return { ...applicantDto(a), subjects, obtained, max, percent: a.absent ? null : percent, result, position: null };
  });
  const passed = rows.filter((r) => r.result === 'pass').sort((x, y) => y.percent - x.percent || y.obtained - x.obtained);
  let prev = null;
  passed.forEach((r, i) => { r.position = prev && prev.percent === r.percent && prev.obtained === r.obtained ? prev.position : i + 1; prev = r; });
  return { papers: paperInfo, rows };
};

const getMarks = async (campusId, testId, classGroupId) => {
  const t = await findTest(campusId, testId);
  await assertClassInTest(t, classGroupId);
  const data = await classResults(t, classGroupId);
  return { test: testDto(t), editable: t.status !== 'declared', ...data };
};

// rows: [{ applicantId, absent, marks: { [paperId]: value | null } }]
const saveMarks = async (campusId, testId, userId, { classGroupId, rows }) => {
  const t = await findTest(campusId, testId);
  if (t.status === 'declared') throw new ApiError(409, 'The result is declared: marks are locked (set the test back to Closed to change them)');
  const papers = await EntryTestPaper.findAll({ where: { entry_test_id: t.id, class_group_id: classGroupId } });
  const paperOf = new Map(papers.map((p) => [p.id, p]));
  const applicants = await EntryTestApplicant.findAll({ where: { entry_test_id: t.id, class_group_id: classGroupId } });
  const valid = new Map(applicants.map((a) => [a.id, a]));
  for (const r of rows) {
    if (!valid.has(r.applicantId)) throw new ApiError(422, 'An applicant is not in this class');
    for (const [pid, v] of Object.entries(r.marks ?? {})) {
      const p = paperOf.get(Number(pid));
      if (!p) throw new ApiError(422, 'Unknown subject');
      if (v === null || v === '' || v === undefined) continue;
      if (!(Number(v) >= 0 && Number(v) <= num(p.total_marks))) throw new ApiError(422, `Marks must be between 0 and ${num(p.total_marks)}`);
    }
  }
  await sequelize.transaction(async (transaction) => {
    for (const r of rows) {
      const a = valid.get(r.applicantId);
      if (a.decision === 'admitted') continue;
      if (r.absent !== undefined) await a.update({ absent: Boolean(r.absent) }, { transaction });
      for (const [pid, v] of Object.entries(r.marks ?? {})) {
        const value = r.absent || v === null || v === '' || v === undefined ? null : Number(v);
        const [m] = await EntryTestMark.findOrCreate({ where: { applicant_id: a.id, entry_test_paper_id: Number(pid) }, defaults: { marks: value, entered_by: userId }, transaction });
        if (num(m.marks) !== value) await m.update({ marks: value, entered_by: userId }, { transaction });
      }
    }
  });
  return getMarks(campusId, testId, classGroupId);
};

const meritList = async (campusId, testId, { classGroupId } = {}) => {
  const t = await findTest(campusId, testId);
  const classIds = classGroupId
    ? [classGroupId]
    : (await EntryTestApplicant.findAll({ where: { entry_test_id: t.id }, attributes: ['class_group_id'], group: ['class_group_id'], raw: true })).map((r) => r.class_group_id);
  const classes = await ClassGroup.findAll({ where: { id: classIds }, include: [{ model: Section, as: 'sections', attributes: ['id', 'name'] }], order: [['level', 'ASC']] });
  const out = [];
  for (const c of classes) {
    const data = await classResults(t, c.id);
    const rows = [...data.rows].sort((x, y) => {
      const rank = (r) => (r.result === 'pass' ? 0 : r.result === 'fail' ? 1 : r.result === 'pending' ? 2 : 3);
      return rank(x) - rank(y) || (x.position ?? 9e9) - (y.position ?? 9e9) || (y.percent ?? -1) - (x.percent ?? -1);
    });
    out.push({
      classInfo: { id: c.id, name: c.name, level: c.level, sections: c.sections.filter((s) => s.name !== null).map((s) => ({ id: s.id, name: s.name })) },
      papers: data.papers,
      rows,
      summary: {
        applicants: rows.length,
        appeared: rows.filter((r) => r.result !== 'absent').length,
        passed: rows.filter((r) => r.result === 'pass').length,
        failed: rows.filter((r) => r.result === 'fail').length,
        admitted: rows.filter((r) => r.decision === 'admitted').length,
      },
    });
  }
  return { test: testDto(t), classes: out };
};

// ── Decisions and admission ──────────────────────────────────────────────────

const setDecision = async (campusId, testId, applicantId, { decision, note }) => {
  const t = await findTest(campusId, testId);
  const a = await findApplicant(t, applicantId);
  if (a.decision === 'admitted') throw new ApiError(409, 'Already admitted');
  await a.update({ decision, decision_note: note?.trim() || null });
  return applicantDto(await findApplicant(t, a.id));
};

// A GR number to suggest: the latest student's, plus one (keeps a "-0" style suffix).
const nextGrNo = async () => {
  const last = await Student.findAll({ attributes: ['gr_no'], order: [['id', 'DESC']], limit: 50, raw: true });
  let best = null;
  for (const s of last) {
    const m = /^(\d+)(.*)$/.exec(String(s.gr_no ?? ''));
    if (m && (!best || Number(m[1]) > best.n)) best = { n: Number(m[1]), suffix: m[2], width: m[1].length };
  }
  if (!best) return null;
  let n = best.n + 1;
  for (;;) {
    const candidate = `${String(n).padStart(best.width, '0')}${best.suffix}`;
    if (!(await Student.findOne({ where: { gr_no: candidate }, attributes: ['id'] }))) return candidate;
    n += 1;
  }
};

// Admit: the Student (with the father's phone as the primary contact) and the Enrollment in the
// applicant's class + chosen section, in the test's session.
const admit = async (campusId, testId, applicantId, userId, { grNo, sectionId, admissionDate, admissionNo }) => {
  const t = await findTest(campusId, testId);
  const a = await findApplicant(t, applicantId);
  if (a.decision === 'admitted') throw new ApiError(409, 'Already admitted');
  if (t.status !== 'declared') throw new ApiError(409, 'Declare the result first');
  const { rows } = await classResults(t, a.class_group_id);
  const me = rows.find((r) => r.id === a.id);
  if (me?.result !== 'pass' && !a.decision_note) {
    throw new ApiError(409, 'This applicant did not pass. Write a note (e.g. "admitted on principal\'s approval") in the decision first.');
  }
  if (!a.father_name) throw new ApiError(422, "The father's name is needed to admit (edit the applicant)");
  const student = await createStudent({
    campusId, sessionId: t.session_id, classGroupId: a.class_group_id, sectionId: sectionId ?? null,
    gr_no: grNo.trim(),
    full_name: a.getDataValue('full_name'),
    father_name: a.getDataValue('father_name'),
    gender: a.gender, date_of_birth: day(a.date_of_birth), b_form_no: a.b_form_no, address: a.address,
    father_cnic: a.father_cnic, admission_date: admissionDate || localToday(), admission_no: admissionNo?.trim() || undefined,
    contacts: a.phone ? [{ name: a.getDataValue('father_name'), label: 'Father', phone: a.phone, is_primary: 1 }] : [],
  });
  await a.update({ decision: 'admitted', admitted_student_id: student.id, admitted_at: new Date(), admitted_by: userId });
  // the applicant's photo becomes the student's photo (a copy: each keeps its own file)
  if (a.photo_public_id) {
    const record = await Student.findByPk(student.id);
    if (record) await copyPhotoTo(record, a.photo_public_id, 'students');
  }
  return applicantDto(await findApplicant(t, a.id));
};

module.exports = {
  listTests, createTest, updateTest, setStatus, deleteTest, getTest, saveClassPapers,
  listApplicants, createApplicant, updateApplicant, deleteApplicant, receiveFee, undoFee, generateRollNumbers,
  getMarks, saveMarks, meritList, setDecision, nextGrNo, admit,
};
