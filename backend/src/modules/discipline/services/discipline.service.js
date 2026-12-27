const { Op } = require('sequelize');
const {
  sequelize, DisciplineRule, DisciplineRecord, DisciplineClearance, Student, Staff, StaffPosting, Enrollment,
  ClassGroup, Section, AcademicSession, Campus, User,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { saveBuffer, removeFile, extOf } = require('../../../utils/localFiles');
const { localToday } = require('../../rota/utils/localDate');
const { CATEGORIES } = require('../utils/categories');

// ── Discipline (Chief Proctor; client, Dec 2026) ─────────────────────────────────
// Rules and regulations per campus (everyone reads), disciplinary records with an optional upload
// on students' and staff profiles (the Chief Proctor adds, only the Super Admin deletes; staff
// records need `read Staff` too, so the PRO sees students' records only), and the discipline
// clearance: a leaving student's discipline account closed by the Chief Proctor, needed for the SLC.

const FOLDER = 'discipline';
const OK_FILES = ['jpg', 'png', 'webp', 'pdf'];
const LEFT = ['withdrawn', 'transferred', 'passed_out'];
const userName = (u) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username : null);
const USER = ['id', 'first_name', 'last_name', 'username'];
const like = (text) => ({ [Op.like]: `%${text}%` });
// the tables come with step 62: before it, nothing is required and nothing is listed
const noTable = (err) => ['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(err?.parent?.code ?? err?.original?.code);

// ── Rules ────────────────────────────────────────────────────────────────────────
const ruleDto = (r) => ({
  id: r.id, campusId: r.campus_id, title: r.title, body: r.body, sortOrder: r.sort_order, isActive: Boolean(r.is_active),
  updatedAt: r.updatedAt, updatedByName: userName(r.updatedByUser ?? r.createdByUser),
});
const RULE_INCLUDE = [
  { model: User, as: 'createdByUser', attributes: USER },
  { model: User, as: 'updatedByUser', attributes: USER },
];

// everyone signed in reads the shown rules; editors (`all`) also get the hidden ones
const listRules = async ({ campusId, all = false }) => {
  try {
    const rows = await DisciplineRule.findAll({
      where: { campus_id: campusId, ...(all ? {} : { is_active: true }) },
      include: RULE_INCLUDE,
      order: [['sort_order', 'ASC'], ['id', 'ASC']],
    });
    return rows.map(ruleDto);
  } catch (err) {
    if (noTable(err)) return [];
    throw err;
  }
};

const cleanRule = ({ title, body }) => {
  const t = String(title ?? '').trim();
  if (!t) throw new ApiError(422, 'Write the rule');
  return { title: t.slice(0, 200), body: String(body ?? '').trim().slice(0, 5000) || null };
};

const createRule = async ({ campusId, title, body, userId }) => {
  const last = await DisciplineRule.max('sort_order', { where: { campus_id: campusId } });
  const row = await DisciplineRule.create({
    campus_id: campusId, ...cleanRule({ title, body }), sort_order: (Number(last) || 0) + 1, is_active: true,
    created_by: userId, updated_by: userId,
  });
  return ruleDto(await DisciplineRule.findByPk(row.id, { include: RULE_INCLUDE }));
};

const findRule = async (campusId, ruleId) => {
  const row = await DisciplineRule.findOne({ where: { id: ruleId, campus_id: campusId } });
  if (!row) throw new ApiError(404, 'Rule not found');
  return row;
};

const updateRule = async ({ campusId, ruleId, title, body, isActive, sortOrder, userId }) => {
  const row = await findRule(campusId, ruleId);
  const patch = { updated_by: userId };
  if (title !== undefined || body !== undefined) Object.assign(patch, cleanRule({ title: title ?? row.title, body: body === undefined ? row.body : body }));
  if (isActive !== undefined) patch.is_active = Boolean(isActive);
  if (sortOrder !== undefined) patch.sort_order = Number(sortOrder) || 0;
  await row.update(patch);
  return ruleDto(await DisciplineRule.findByPk(row.id, { include: RULE_INCLUDE }));
};

// Super Admin only (route); records that named the rule keep their text, the link is cleared
const deleteRule = async ({ campusId, ruleId }) => {
  const row = await findRule(campusId, ruleId);
  await row.destroy();
  return { id: row.id };
};

// ── People (who a record can be about) ───────────────────────────────────────────
const enrollmentInclude = [
  { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name'] },
  { model: Section, as: 'section', attributes: ['id', 'name'] },
  { model: AcademicSession, as: 'session', attributes: ['id', 'name', 'start_date'] },
];

// students enrolled at the campus (active ones first) / staff posted there, by name, GR No, CNIC
const searchPeople = async ({ ability, campusId, kind, q }) => {
  const text = String(q ?? '').trim();
  if (kind === 'staff') {
    if (!ability.can('read', 'Staff')) throw new ApiError(403, 'You may not see staff records');
    const rows = await Staff.findAll({
      where: text ? { [Op.or]: [{ full_name: like(text) }, { cnic: like(text) }] } : undefined,
      attributes: ['id', 'full_name', 'gender', 'cnic', 'photo_url'],
      include: [{ model: StaffPosting, as: 'postings', required: true, where: { campus_id: campusId, is_active: 1 }, attributes: ['id', 'employee_no'] }],
      order: [['full_name', 'ASC']],
      limit: 30,
    });
    return rows.map((s) => ({ kind: 'staff', id: s.id, fullName: s.full_name, cnic: s.cnic, employeeNo: s.postings?.[0]?.employee_no ?? null, photoUrl: s.photo_url ?? null }));
  }
  const rows = await Enrollment.findAll({
    where: { campus_id: campusId, status: { [Op.in]: ['active', ...LEFT] } },
    include: [
      {
        model: Student, as: 'student', required: true, attributes: ['id', 'full_name', 'gender', 'gr_no', 'father_name', 'photo_url'],
        ...(text ? { where: { [Op.or]: [{ full_name: like(text) }, { gr_no: like(text) }, { father_name: like(text) }] } } : {}),
      },
      ...enrollmentInclude,
    ],
    order: [['status', 'ASC'], ['id', 'DESC']],
    limit: 120,
  });
  // one row per student: the active enrollment, else the latest
  const seen = new Map();
  for (const e of rows) {
    const prev = seen.get(e.student_id);
    if (!prev || (e.status === 'active' && prev.status !== 'active')) seen.set(e.student_id, e);
  }
  return [...seen.values()].slice(0, 30).map((e) => ({
    kind: 'student', id: e.student.id, fullName: e.student.full_name, grNo: e.student.gr_no, fatherName: e.student.father_name,
    photoUrl: e.student.photo_url ?? null, className: e.classGroup?.name ?? null, sectionName: e.section?.name ?? null,
    sessionName: e.session?.name ?? null, left: e.status !== 'active',
  }));
};

// ── Records ──────────────────────────────────────────────────────────────────────
const RECORD_INCLUDE = [
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
  { model: Student, as: 'student', attributes: ['id', 'full_name', 'gender', 'gr_no', 'father_name', 'photo_url'] },
  { model: Enrollment, as: 'enrollment', attributes: ['id'], include: enrollmentInclude.slice(0, 2) },
  { model: Staff, as: 'staff', attributes: ['id', 'full_name', 'gender', 'cnic', 'photo_url'] },
  { model: DisciplineRule, as: 'rule', attributes: ['id', 'title'] },
  { model: User, as: 'createdByUser', attributes: USER },
];

const recordDto = (r) => ({
  id: r.id,
  kind: r.kind,
  campusId: r.campus_id,
  campusName: r.campus?.name ?? null,
  incidentDate: r.incident_date,
  category: r.category,
  categoryLabel: CATEGORIES[r.category] ?? r.category,
  title: r.title,
  details: r.details,
  actionTaken: r.action_taken,
  rule: r.rule ? { id: r.rule.id, title: r.rule.title } : null,
  file: r.file_url ? { url: r.file_url, name: r.file_name } : null,
  createdAt: r.createdAt,
  createdByName: userName(r.createdByUser),
  person: r.kind === 'student'
    ? {
      id: r.student?.id, fullName: r.student?.full_name, grNo: r.student?.gr_no, fatherName: r.student?.father_name,
      photoUrl: r.student?.photo_url ?? null,
      className: r.enrollment?.classGroup?.name ?? null, sectionName: r.enrollment?.section?.name ?? null,
    }
    : { id: r.staff?.id, fullName: r.staff?.full_name, cnic: r.staff?.cnic, photoUrl: r.staff?.photo_url ?? null },
});

const assertKind = (ability, kind) => {
  if (kind === 'staff' && !ability.can('read', 'Staff')) throw new ApiError(403, 'You may not see staff records');
};

// one campus's records (newest first); a person's records with studentId / staffId
const listRecords = async ({ ability, campusId, kind = 'student', q, from, to, category, studentId, staffId, limit = 500 }) => {
  assertKind(ability, kind);
  const text = String(q ?? '').trim();
  const where = { campus_id: campusId, kind };
  if (category) where.category = category;
  if (studentId) where.student_id = studentId;
  if (staffId) where.staff_id = staffId;
  if (from || to) where.incident_date = { ...(from ? { [Op.gte]: from } : {}), ...(to ? { [Op.lte]: to } : {}) };
  if (text) {
    where[Op.or] = [
      { title: like(text) }, { details: like(text) }, { action_taken: like(text) },
      kind === 'student' ? { '$student.full_name$': like(text) } : { '$staff.full_name$': like(text) },
      ...(kind === 'student' ? [{ '$student.gr_no$': like(text) }] : []),
    ];
  }
  try {
    const rows = await DisciplineRecord.findAll({
      where, include: RECORD_INCLUDE, order: [['incident_date', 'DESC'], ['id', 'DESC']], limit, subQuery: false,
    });
    return rows.map(recordDto);
  } catch (err) {
    if (noTable(err)) return [];
    throw err;
  }
};

// a student's records at EVERY campus (the profile's Discipline tab)
const studentRecords = async ({ studentId }) => {
  try {
    const rows = await DisciplineRecord.findAll({
      where: { kind: 'student', student_id: studentId }, include: RECORD_INCLUDE, order: [['incident_date', 'DESC'], ['id', 'DESC']],
    });
    return rows.map(recordDto);
  } catch (err) {
    if (noTable(err)) return [];
    throw err;
  }
};

// the student's enrollment at this campus: the active one, else the latest (404 when never here)
const enrollmentAt = async (campusId, studentId, transaction) => {
  const rows = await Enrollment.findAll({
    where: { student_id: studentId, campus_id: campusId },
    include: [
      { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'photo_url'] },
      ...enrollmentInclude,
    ],
    order: [[{ model: AcademicSession, as: 'session' }, 'start_date', 'DESC'], ['id', 'DESC']],
    transaction,
  });
  if (!rows.length) throw new ApiError(404, 'This student was never enrolled at this campus');
  return rows.find((e) => e.status === 'active') ?? rows[0];
};

const createRecord = async ({ ability, campusId, kind, studentId, staffId, incidentDate, category, title, details, actionTaken, ruleId, file, userId }) => {
  assertKind(ability, kind);
  if (!CATEGORIES[category]) throw new ApiError(422, 'Choose what kind of record it is');
  const t = String(title ?? '').trim();
  if (!t) throw new ApiError(422, 'Write what happened (a short title)');
  const day = String(incidentDate ?? '').slice(0, 10);
  if (!day) throw new ApiError(422, 'Choose the date');
  if (day > localToday()) throw new ApiError(422, 'The date cannot be in the future');
  const row = {
    campus_id: campusId, kind, incident_date: day, category, title: t.slice(0, 200),
    details: String(details ?? '').trim().slice(0, 5000) || null,
    action_taken: String(actionTaken ?? '').trim().slice(0, 300) || null,
    created_by: userId,
  };
  if (kind === 'student') {
    if (!studentId) throw new ApiError(422, 'Choose the student');
    const e = await enrollmentAt(campusId, studentId);
    row.student_id = studentId;
    row.enrollment_id = e.id;
  } else {
    if (!staffId) throw new ApiError(422, 'Choose the staff member');
    const p = await StaffPosting.findOne({ where: { staff_id: staffId, campus_id: campusId, is_active: 1 }, attributes: ['id'] });
    if (!p) throw new ApiError(404, 'This staff member does not work at this campus');
    row.staff_id = staffId;
  }
  if (ruleId) {
    const rule = await DisciplineRule.findOne({ where: { id: ruleId, campus_id: campusId }, attributes: ['id'] });
    if (!rule) throw new ApiError(422, 'That rule is not one of this campus');
    row.rule_id = rule.id;
  }
  if (file) {
    // the kind of file from its first bytes, before anything is saved
    if (!OK_FILES.includes(extOf(file.buffer, ''))) throw new ApiError(422, 'Attach a photo (JPG, PNG, WebP) or a PDF');
    const saved = saveBuffer(file.buffer, FOLDER, { originalName: file.originalname });
    row.file_url = saved.secure_url;
    row.file_public_id = saved.public_id;
    row.file_name = String(file.originalname ?? '').slice(0, 200) || null;
  }
  const created = await DisciplineRecord.create(row);
  return recordDto(await DisciplineRecord.findByPk(created.id, { include: RECORD_INCLUDE }));
};

// Super Admin only (route): a wrong entry; its file goes too
const deleteRecord = async ({ campusId, recordId, studentId }) => {
  const row = await DisciplineRecord.findOne({ where: { id: recordId, ...(campusId ? { campus_id: campusId } : {}), ...(studentId ? { student_id: studentId } : {}) } });
  if (!row) throw new ApiError(404, 'Record not found');
  await row.destroy();
  if (row.file_public_id) {
    try { await removeFile(row.file_public_id); } catch { /* best effort */ }
  }
  return { id: row.id };
};

// ── Discipline clearance (SLC) ───────────────────────────────────────────────────
const clearanceInclude = [
  { model: Campus, as: 'campus', attributes: ['id', 'name'] },
  { model: User, as: 'closedByUser', attributes: USER },
  { model: User, as: 'reopenedByUser', attributes: USER },
];
const clearanceDto = (c) => (c ? {
  id: c.id, status: c.status, campusId: c.campus_id, campusName: c.campus?.name ?? null, studentId: c.student_id,
  note: c.note, recordsCount: c.records_count,
  closedAt: c.closed_at, closedByName: userName(c.closedByUser),
  reopenedAt: c.reopened_at, reopenedByName: userName(c.reopenedByUser), reopenReason: c.reopen_reason,
} : null);

const studentDto = (e) => ({
  id: e.student.id, fullName: e.student.full_name, fatherName: e.student.father_name, grNo: e.student.gr_no,
  photoUrl: e.student.photo_url ?? null, enrollmentId: e.id, enrollmentStatus: e.status, leftOn: e.left_on ?? null,
  className: e.classGroup?.name ?? null, sectionName: e.section?.name ?? null, sessionName: e.session?.name ?? null,
});

// students (of the given ids) whose discipline account is closed; `null` = before step 62 (no check)
const closedStudentIds = async (studentIds) => {
  if (!studentIds.length) return new Set();
  try {
    const rows = await DisciplineClearance.findAll({ where: { student_id: { [Op.in]: studentIds }, status: 'closed' }, attributes: ['student_id'], raw: true });
    return new Set(rows.map((r) => r.student_id));
  } catch (err) {
    if (noTable(err)) return null;
    throw err;
  }
};

const countRecords = async (studentIds) => {
  if (!studentIds.length) return new Map();
  const rows = await DisciplineRecord.findAll({
    where: { kind: 'student', student_id: { [Op.in]: studentIds } },
    attributes: ['student_id', [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: ['student_id'], raw: true,
  });
  return new Map(rows.map((r) => [r.student_id, Number(r.n)]));
};

const activeClearance = (studentId, transaction) => DisciplineClearance.findOne({
  where: { student_id: studentId, status: 'closed' }, include: clearanceInclude, transaction,
});

// one student: their records, the current clearance and its history
const clearanceStatus = async ({ campusId, studentId }) => {
  const e = await enrollmentAt(campusId, studentId);
  const [records, current, history] = await Promise.all([
    studentRecords({ studentId }),
    activeClearance(studentId),
    DisciplineClearance.findAll({ where: { student_id: studentId }, include: clearanceInclude, order: [['id', 'DESC']], limit: 10 }),
  ]);
  return { student: studentDto(e), records, clearance: clearanceDto(current), history: history.map(clearanceDto) };
};

// waiting: students who left this campus (not active anywhere) whose discipline account is open;
// closed / reopened: the clearances of this campus, newest first
const listClearances = async ({ campusId, view = 'waiting', q, limit = 300 }) => {
  const text = String(q ?? '').trim();
  const studentWhere = text ? { [Op.or]: [{ full_name: like(text) }, { gr_no: like(text) }] } : undefined;
  try {
    if (view === 'closed' || view === 'reopened') {
      const rows = await DisciplineClearance.findAll({
        where: { campus_id: campusId, status: view },
        include: [
          ...clearanceInclude,
          { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender'], ...(studentWhere ? { where: studentWhere } : {}) },
          { model: Enrollment, as: 'enrollment', attributes: ['id', 'status', 'left_on'], include: enrollmentInclude },
        ],
        order: [[view === 'closed' ? 'closed_at' : 'reopened_at', 'DESC']],
        limit,
      });
      return rows.map((r) => ({
        ...clearanceDto(r),
        student: { id: r.student?.id, fullName: r.student?.full_name, fatherName: r.student?.father_name, grNo: r.student?.gr_no },
        className: r.enrollment?.classGroup?.name ?? null, sectionName: r.enrollment?.section?.name ?? null,
        sessionName: r.enrollment?.session?.name ?? null, enrollmentStatus: r.enrollment?.status ?? null, leftOn: r.enrollment?.left_on ?? null,
      }));
    }
    const left = await Enrollment.findAll({
      where: { campus_id: campusId, status: { [Op.in]: LEFT } },
      include: [
        { model: Student, as: 'student', attributes: ['id', 'full_name', 'father_name', 'gr_no', 'gender', 'photo_url'], ...(studentWhere ? { where: studentWhere } : {}) },
        ...enrollmentInclude,
      ],
      order: [['left_on', 'DESC'], ['id', 'DESC']],
    });
    const ids = [...new Set(left.map((e) => e.student_id))];
    const [closed, active, counts] = await Promise.all([
      closedStudentIds(ids),
      ids.length ? Enrollment.findAll({ where: { student_id: { [Op.in]: ids }, status: 'active' }, attributes: ['student_id'], raw: true }) : [],
      countRecords(ids),
    ]);
    const stillHere = new Set(active.map((a) => a.student_id));
    const seen = new Set();
    const out = [];
    for (const e of left) {
      if (seen.has(e.student_id) || closed?.has(e.student_id) || stillHere.has(e.student_id)) continue;
      seen.add(e.student_id);
      out.push({ ...studentDto(e), reason: e.status_reason ?? null, records: counts.get(e.student_id) ?? 0 });
      if (out.length >= limit) break;
    }
    return out;
  } catch (err) {
    if (noTable(err)) return [];
    throw err;
  }
};

const closeAccount = async ({ campusId, studentId, note, userId }) => {
  const id = await sequelize.transaction(async (transaction) => {
    await Student.findByPk(studentId, { transaction, lock: transaction.LOCK.UPDATE });
    const e = await enrollmentAt(campusId, studentId, transaction);
    if (await activeClearance(studentId, transaction)) throw new ApiError(409, 'This discipline account is already closed');
    const records = await DisciplineRecord.count({ where: { kind: 'student', student_id: studentId }, transaction });
    const row = await DisciplineClearance.create({
      campus_id: campusId, student_id: studentId, enrollment_id: e.id, status: 'closed',
      note: String(note ?? '').trim().slice(0, 300) || null, records_count: records,
      closed_by: userId, closed_at: new Date(),
    }, { transaction });
    return row.id;
  });
  return clearanceDto(await DisciplineClearance.findByPk(id, { include: clearanceInclude }));
};

const reopenAccount = async ({ campusId, clearanceId, reason, userId }) => {
  const text = String(reason ?? '').trim();
  if (!text) throw new ApiError(422, 'Write why the account is reopened');
  const row = await DisciplineClearance.findOne({ where: { id: clearanceId, campus_id: campusId } });
  if (!row) throw new ApiError(404, 'Clearance not found');
  if (row.status !== 'closed') throw new ApiError(409, 'This account is already open');
  await row.update({ status: 'reopened', reopened_by: userId, reopened_at: new Date(), reopen_reason: text.slice(0, 300) });
  return clearanceDto(await DisciplineClearance.findByPk(row.id, { include: clearanceInclude }));
};

module.exports = {
  CATEGORIES,
  listRules, createRule, updateRule, deleteRule,
  searchPeople, listRecords, studentRecords, createRecord, deleteRecord,
  closedStudentIds, clearanceStatus, listClearances, closeAccount, reopenAccount,
};
