const { Op } = require('sequelize');
const {
  sequelize, User, Role, Campus, UserGlobalRole, UserRoleCampus, Staff, Student, Enrollment, ClassGroup, Section, AcademicSession,
} = require('../../../models');
const bcrypt = require('bcryptjs');
const ApiError = require('../../../utils/ApiError');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12;

// Profile → Users' profile: every login account with its roles (and campuses), the person it
// belongs to (staff / student), active or not, and the last sign-in. Super Admin can switch an
// account off (it can no longer sign in) and on again; School Admin views.

const ROLE_LABEL = {
  SUPER_ADMIN: 'Super Admin', SCHOOL_ADMIN: 'School Admin', CAMPUS_ADMIN: 'Campus Admin', PRINCIPAL: 'Principal',
  TEACHER: 'Teacher', EXAM_CONTROLLER: 'Exam Controller', ACCOUNTANT: 'Accountant', RECEPTIONIST: 'Receptionist',
  GUARDIAN: 'Guardian', STUDENT: 'Student',
};

// campusOnly (Campus Admin): only accounts with a role at that campus, and only those roles shown.
const listAccounts = async ({ search, role, campusId, status, campusOnly = false } = {}) => {
  const where = {};
  if (search) {
    where[Op.or] = [
      { first_name: { [Op.like]: `%${search}%` } }, { last_name: { [Op.like]: `%${search}%` } },
      { username: { [Op.like]: `%${search}%` } }, { email: { [Op.like]: `%${search}%` } }, { phone: { [Op.like]: `%${search}%` } },
    ];
  }
  if (status === 'active') where.is_active = true;
  if (status === 'inactive') where.is_active = false;
  const users = await User.findAll({
    where,
    attributes: ['id', 'first_name', 'last_name', 'gender', 'username', 'email', 'phone', 'profile_photo', 'is_active', 'last_login_at', 'createdAt'],
    order: [['first_name', 'ASC'], ['id', 'ASC']],
    limit: 1000,
  });
  const ids = users.map((u) => u.id);
  const [globals, campusRoles, staff, students, session] = await Promise.all([
    UserGlobalRole.findAll({ where: { user_id: ids, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }] }),
    UserRoleCampus.findAll({ where: { user_id: ids, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }, { model: Campus, as: 'campus', attributes: ['id', 'name'] }] }),
    Staff.findAll({ where: { user_id: ids }, attributes: ['id', 'user_id', 'full_name', 'gender', 'date_of_birth'] }),
    Student.findAll({ where: { user_id: ids }, attributes: ['id', 'user_id', 'full_name', 'gr_no', 'gender', 'date_of_birth'] }),
    AcademicSession.findOne({ where: { status: 'active' } }),
  ]);
  const enrollments = students.length && session ? await Enrollment.findAll({
    where: { student_id: students.map((s) => s.id), session_id: session.id, status: 'active' },
    include: [{ model: ClassGroup, as: 'classGroup', attributes: ['name'] }, { model: Section, as: 'section', attributes: ['name'] }],
  }) : [];

  let rows = users.map((u) => {
    const roles = [
      ...globals.filter((g) => g.user_id === u.id).map((g) => ({ role: g.role?.name, label: ROLE_LABEL[g.role?.name] ?? g.role?.name, campusId: null, campusName: 'All campuses' })),
      ...campusRoles.filter((r) => r.user_id === u.id).map((r) => ({ assignmentId: r.id, role: r.role?.name, label: ROLE_LABEL[r.role?.name] ?? r.role?.name, campusId: r.campus_id, campusName: r.campus?.name })),
    ];
    const st = staff.find((s) => s.user_id === u.id);
    const pu = students.find((s) => s.user_id === u.id);
    const en = pu && enrollments.find((e) => e.student_id === pu.id);
    return {
      id: u.id,
      name: [u.first_name, u.last_name].filter(Boolean).join(' '),
      username: u.username,
      email: u.email,
      phone: u.phone,
      photo: u.profile_photo,
      isActive: Boolean(u.is_active),
      lastLoginAt: u.last_login_at,
      createdAt: u.createdAt,
      roles,
      person: st ? { kind: 'staff', id: st.id, name: st.full_name, hasDob: Boolean(st.date_of_birth) }
        : pu ? { kind: 'student', id: pu.id, name: pu.full_name, grNo: pu.gr_no, hasDob: Boolean(pu.date_of_birth), className: en?.classGroup?.name ?? null, sectionName: en?.section?.name ?? null }
          : null,
    };
  });
  if (role) rows = rows.filter((r) => r.roles.some((x) => x.role === role));
  if (campusOnly) {
    rows = rows.map((r) => ({ ...r, roles: r.roles.filter((x) => x.campusId === campusId) })).filter((r) => r.roles.length);
  } else if (campusId) rows = rows.filter((r) => r.roles.some((x) => x.campusId === campusId || x.campusId === null));
  return {
    accounts: rows,
    totals: { all: rows.length, active: rows.filter((r) => r.isActive).length, inactive: rows.filter((r) => !r.isActive).length },
    roles: Object.entries(ROLE_LABEL).filter(([v]) => !campusOnly || !['SUPER_ADMIN', 'SCHOOL_ADMIN'].includes(v)).map(([value, label]) => ({ value, label })),
  };
};

const setActive = async ({ userId, isActive, actorId }) => {
  if (userId === actorId && !isActive) throw new ApiError(422, 'You cannot switch off your own account');
  const u = await User.findByPk(userId);
  if (!u) throw new ApiError(404, 'Account not found');
  await u.update({ is_active: isActive });
  return { id: u.id, isActive: Boolean(u.is_active) };
};

// ── Super Admin: username, password, roles ─────────────────────────────────────
// Passwords are stored encrypted (one-way): nobody can read one back, only set a new one.

const findUser = async (userId) => {
  const u = await User.findByPk(userId);
  if (!u) throw new ApiError(404, 'Account not found');
  return u;
};

const setUsername = async ({ userId, username }) => {
  const u = await findUser(userId);
  const clean = String(username).trim();
  if (clean.length < 3) throw new ApiError(422, 'The username needs at least 3 characters');
  const taken = await User.findOne({ where: { username: clean, id: { [Op.ne]: userId } } });
  if (taken) throw new ApiError(409, 'This username is already used by another account');
  await u.update({ username: clean });
  return { id: u.id, username: u.username };
};

// mode 'set' = the password typed by Super Admin; 'dob' = back to the first-login password, the
// person's date of birth as DDMMYYYY (students / staff). The new password is returned ONCE so it
// can be given to the person.
const resetPassword = async ({ userId, mode, password }) => {
  const u = await findUser(userId);
  let next = password;
  if (mode === 'dob') {
    const person = (await Staff.findOne({ where: { user_id: userId }, attributes: ['date_of_birth'] }))
      ?? (await Student.findOne({ where: { user_id: userId }, attributes: ['date_of_birth'] }));
    const dob = person?.date_of_birth;
    if (!dob) throw new ApiError(422, 'This account has no date of birth on record: type a new password instead');
    const [y, m, d] = String(dob).slice(0, 10).split('-');
    next = `${d}${m}${y}`;
  }
  if (!next || String(next).length < 8) throw new ApiError(422, 'The password needs at least 8 characters');
  await u.update({ password_hash: await bcrypt.hash(String(next), SALT_ROUNDS) });
  return { id: u.id, username: u.username, password: String(next) };
};

// Campus roles Super Admin can give (students / guardians get theirs from admission).
const ASSIGNABLE = ['CAMPUS_ADMIN', 'PRINCIPAL', 'TEACHER', 'EXAM_CONTROLLER', 'ACCOUNTANT', 'RECEPTIONIST'];

const roleOptions = async () => {
  const [roles, campuses] = await Promise.all([
    Role.findAll({ where: { name: ASSIGNABLE, layer: 'campus', is_active: 1 }, attributes: ['id', 'name'] }),
    Campus.findAll({ attributes: ['id', 'name'], order: [['id', 'ASC']] }),
  ]);
  return {
    roles: ASSIGNABLE.filter((n) => roles.some((r) => r.name === n)).map((n) => ({ value: n, label: ROLE_LABEL[n] })),
    campuses: campuses.map((c) => ({ id: c.id, name: c.name })),
  };
};

// One campus (campusId), or allCampuses = the role at every campus (campuses that already
// have it are left as they are). The person's roles at a campus work together (one sidebar).
const addRole = async ({ userId, role, campusId, allCampuses = false }) => {
  await findUser(userId);
  if (!ASSIGNABLE.includes(role)) throw new ApiError(422, 'This role cannot be given here');
  const r = await Role.findOne({ where: { name: role, layer: 'campus' } });
  if (!r) throw new ApiError(422, 'Role not found');
  let campusIds;
  if (allCampuses) {
    campusIds = (await Campus.findAll({ attributes: ['id'], order: [['id', 'ASC']] })).map((c) => c.id);
  } else {
    if (!campusId) throw new ApiError(422, 'Choose a campus');
    if (!(await Campus.findByPk(campusId))) throw new ApiError(422, 'Campus not found');
    campusIds = [campusId];
  }
  let given = 0;
  await sequelize.transaction(async (transaction) => { // every campus, or none
    for (const id of campusIds) {
      const existing = await UserRoleCampus.findOne({ where: { user_id: userId, role_id: r.id, campus_id: id }, transaction });
      if (existing?.is_active) continue;
      if (existing) await existing.update({ is_active: 1 }, { transaction });
      else await UserRoleCampus.create({ user_id: userId, role_id: r.id, campus_id: id, is_active: 1 }, { transaction });
      given += 1;
    }
  });
  if (!given) {
    throw new ApiError(409, allCampuses
      ? 'This account already has that role at every campus'
      : 'This account already has that role at that campus');
  }
  return { ok: true, given };
};

const removeRole = async ({ userId, assignmentId }) => {
  const a = await UserRoleCampus.findOne({ where: { id: assignmentId, user_id: userId, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }] });
  if (!a) throw new ApiError(404, 'Role not found on this account');
  if (!ASSIGNABLE.includes(a.role?.name)) throw new ApiError(422, 'A student / guardian role cannot be removed here');
  await a.update({ is_active: 0 });
  return { ok: true };
};

module.exports = { listAccounts, setActive, setUsername, resetPassword, roleOptions, addRole, removeRole };
