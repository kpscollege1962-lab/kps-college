const { Op } = require('sequelize');
const {
  sequelize, User, Role, Campus, UserGlobalRole, UserRoleCampus, Staff, Student, Enrollment, ClassGroup, Section,
} = require('../../../models');
const bcrypt = require('bcryptjs');
const ApiError = require('../../../utils/ApiError');
const { tell } = require('../../../utils/messageEvents');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12;

// Profile → Users' profile: every login account with its roles (and campuses), the person it
// belongs to (staff / student), active or not, and the last sign-in. Super Admin can switch an
// account off (it can no longer sign in) and on again; School Admin views.

const ROLE_LABEL = {
  SUPER_ADMIN: 'Super Admin', SCHOOL_ADMIN: 'School Admin', CAMPUS_ADMIN: 'Campus Admin', PRINCIPAL: 'Principal',
  TEACHER: 'Teacher', EXAM_CONTROLLER: 'Exam Controller', ACCOUNTANT: 'Accountant', RECEPTIONIST: 'Receptionist', LIBRARIAN: 'Librarian', PRO: 'PRO', CHIEF_PROCTOR: 'Chief Proctor',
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
  const [globals, campusRoles, staff, students] = await Promise.all([
    UserGlobalRole.findAll({ where: { user_id: ids, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }] }),
    UserRoleCampus.findAll({ where: { user_id: ids, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }, { model: Campus, as: 'campus', attributes: ['id', 'name'] }] }),
    Staff.findAll({ where: { user_id: ids }, attributes: ['id', 'user_id', 'full_name', 'gender', 'date_of_birth'] }),
    Student.findAll({ where: { user_id: ids }, attributes: ['id', 'user_id', 'full_name', 'gr_no', 'gender', 'date_of_birth'] }),
  ]);
  // each student's ONE active enrollment (any live session: two sessions may be active at once)
  const enrollments = students.length ? await Enrollment.findAll({
    where: { student_id: students.map((s) => s.id), status: 'active' },
    include: [{ model: ClassGroup, as: 'classGroup', attributes: ['name'] }, { model: Section, as: 'section', attributes: ['name'] }],
  }) : [];

  let rows = users.map((u) => {
    const roles = [
      ...globals.filter((g) => g.user_id === u.id).map((g) => ({ globalAssignmentId: g.id, role: g.role?.name, label: ROLE_LABEL[g.role?.name] ?? g.role?.name, campusId: null, campusName: 'All campuses' })),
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

// ── Who may change an account ──────────────────────────────────────────────────
// Super Admin: every account. School Admin (manage User too): every account EXCEPT the admin
// accounts (an account holding Super Admin or School Admin), and never the School Admin role.

const GLOBAL_ASSIGNABLE = ['SCHOOL_ADMIN'];

const globalRoleNames = async (userId) => (await UserGlobalRole.findAll({
  where: { user_id: userId, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }],
})).map((g) => g.role?.name).filter(Boolean);

// { id, isSuper, campusId? } of the signed-in person; campusId = acting through /campuses/:id/users
// (a Campus Admin managing the accounts of their own campus)
const actorOf = async (userId, campusId = null) => ({
  id: userId, isSuper: (await globalRoleNames(userId)).includes('SUPER_ADMIN'), ...(campusId ? { campusId } : {}),
});

// Campus Admin (actor.campusId): only accounts whose roles are ALL at their campus, never a Campus
// Admin account (another one, or their own here: Settings is for that) and never admin accounts.
const assertMayChange = async (actor, userId) => {
  if (actor?.isSuper) return;
  if ((await globalRoleNames(userId)).length) {
    throw new ApiError(403, 'Only the Super Admin can change an admin account (Super Admin / School Admin)');
  }
  if (actor?.campusId) {
    const held = await UserRoleCampus.findAll({
      where: { user_id: userId, is_active: 1 }, attributes: ['campus_id'], include: [{ model: Role, as: 'role', attributes: ['name'] }],
    });
    if (!held.length || held.some((r) => r.campus_id !== actor.campusId)) {
      throw new ApiError(403, 'This account is not only at your campus: ask the School Admin');
    }
    if (held.some((r) => r.role?.name === 'CAMPUS_ADMIN')) {
      throw new ApiError(403, 'Only the School Admin or Super Admin can change a Campus Admin account');
    }
  }
};
// the roles a Campus Admin may give / take at their own campus (not Campus Admin itself)
const campusActorRole = (actor, role) => {
  if (actor?.campusId && role === 'CAMPUS_ADMIN') throw new ApiError(403, 'Only the School Admin or Super Admin can give the Campus Admin role');
};

const setActive = async ({ userId, isActive, actorId, actor }) => {
  if (userId === actorId && !isActive) throw new ApiError(422, 'You cannot switch off your own account');
  const u = await User.findByPk(userId);
  if (!u) throw new ApiError(404, 'Account not found');
  await assertMayChange(actor, userId);
  await u.update({ is_active: isActive });
  return { id: u.id, isActive: Boolean(u.is_active) };
};

// ── Super Admin: username, password, roles ─────────────────────────────────────
// Passwords are stored encrypted (one-way): nobody can read one back, only set a new one.

const findUser = async (userId, transaction) => {
  const u = await User.findByPk(userId, { transaction });
  if (!u) throw new ApiError(404, 'Account not found');
  return u;
};

const setUsername = async ({ userId, username, actor }) => {
  const u = await findUser(userId);
  await assertMayChange(actor, userId);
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
const resetPassword = async ({ userId, mode, password, actor }) => {
  const u = await findUser(userId);
  await assertMayChange(actor, userId);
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
// RECEPTIONIST is no longer given (27 Dec 2026, client): PRO does the front desk too.
const ASSIGNABLE = ['CAMPUS_ADMIN', 'PRINCIPAL', 'TEACHER', 'EXAM_CONTROLLER', 'ACCOUNTANT', 'LIBRARIAN', 'PRO', 'CHIEF_PROCTOR'];

// roles: campus roles (given at a campus); globalRoles: School Admin, only for the Super Admin.
const roleOptions = async ({ actor } = {}) => {
  const campusActor = actor?.campusId && !actor.isSuper;
  const [roles, globals, campuses] = await Promise.all([
    Role.findAll({ where: { name: ASSIGNABLE, layer: 'campus', is_active: 1 }, attributes: ['id', 'name'] }),
    actor?.isSuper ? Role.findAll({ where: { name: GLOBAL_ASSIGNABLE, layer: 'global', is_active: 1 }, attributes: ['name'] }) : [],
    Campus.findAll({ attributes: ['id', 'name'], order: [['id', 'ASC']] }),
  ]);
  return {
    roles: ASSIGNABLE.filter((n) => roles.some((r) => r.name === n) && !(campusActor && n === 'CAMPUS_ADMIN')).map((n) => ({ value: n, label: ROLE_LABEL[n] })),
    globalRoles: GLOBAL_ASSIGNABLE.filter((n) => globals.some((r) => r.name === n)).map((n) => ({ value: n, label: ROLE_LABEL[n] })),
    campuses: campuses.filter((c) => !campusActor || c.id === actor.campusId).map((c) => ({ id: c.id, name: c.name })),
    isSuper: Boolean(actor?.isSuper),
  };
};

// School Admin (a role for the whole school, no campus): Super Admin only. While an account holds
// it, the account works as School Admin (its campus roles are not used).
const giveGlobalRole = async ({ userId, role, actor, transaction }) => {
  if (!actor?.isSuper) throw new ApiError(403, 'Only the Super Admin can give the School Admin role');
  if (!GLOBAL_ASSIGNABLE.includes(role)) throw new ApiError(422, 'This role cannot be given here');
  const r = await Role.findOne({ where: { name: role, layer: 'global' }, transaction });
  if (!r) throw new ApiError(422, 'Role not found');
  const held = await UserGlobalRole.findAll({ where: { user_id: userId, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }], transaction });
  if (await Student.findOne({ where: { user_id: userId }, attributes: ['id'], transaction })) {
    throw new ApiError(422, 'This is a student’s account: the School Admin role cannot be given to it');
  }
  if (held.some((g) => g.role?.name === 'SUPER_ADMIN')) throw new ApiError(422, 'This is the Super Admin account: it already has every right');
  if (held.some((g) => g.role_id === r.id)) throw new ApiError(409, `This account is already ${ROLE_LABEL[role]}`);
  const existing = await UserGlobalRole.findOne({ where: { user_id: userId, role_id: r.id }, transaction });
  if (existing) await existing.update({ is_active: 1 }, { transaction });
  else await UserGlobalRole.create({ user_id: userId, role_id: r.id, is_active: 1 }, { transaction });
  return { ok: true, given: 1 };
};

const removeGlobalRole = async ({ userId, assignmentId, actor }) => {
  if (!actor?.isSuper) throw new ApiError(403, 'Only the Super Admin can take the School Admin role away');
  const a = await UserGlobalRole.findOne({ where: { id: assignmentId, user_id: userId, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }] });
  if (!a) throw new ApiError(404, 'Role not found on this account');
  if (!GLOBAL_ASSIGNABLE.includes(a.role?.name)) throw new ApiError(422, 'The Super Admin role cannot be removed here');
  await a.update({ is_active: 0 });
  return { ok: true };
};

// One campus (campusId), or allCampuses = the role at every campus (campuses that already
// have it are left as they are). The person's roles at a campus work together (one sidebar).
const addRole = async ({ userId, role, campusId, allCampuses = false, actor, transaction: outer }) => {
  await findUser(userId, outer);
  if (GLOBAL_ASSIGNABLE.includes(role)) return giveGlobalRole({ userId, role, actor, transaction: outer });
  if (!outer) await assertMayChange(actor, userId);
  if (actor?.campusId && !actor.isSuper) {
    campusActorRole(actor, role);
    if (allCampuses || (campusId && Number(campusId) !== actor.campusId)) throw new ApiError(403, 'You can give roles at your own campus only');
    campusId = actor.campusId;
    allCampuses = false;
  }
  // a student's login is the student's own: staff roles go on the staff member's account
  if (await Student.findOne({ where: { user_id: userId }, attributes: ['id'], transaction: outer })) {
    throw new ApiError(422, 'This is a student’s account: staff roles cannot be given to it');
  }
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
  const work = async (transaction) => { // every campus, or none
    for (const id of campusIds) {
      const existing = await UserRoleCampus.findOne({ where: { user_id: userId, role_id: r.id, campus_id: id }, transaction });
      if (existing?.is_active) continue;
      if (existing) await existing.update({ is_active: 1 }, { transaction });
      else await UserRoleCampus.create({ user_id: userId, role_id: r.id, campus_id: id, is_active: 1 }, { transaction });
      given += 1;
    }
  };
  if (outer) await work(outer); else await sequelize.transaction(work);
  if (!given) {
    throw new ApiError(409, allCampuses
      ? 'This account already has that role at every campus'
      : 'This account already has that role at that campus');
  }
  return { ok: true, given };
};

const removeRole = async ({ userId, assignmentId, actor }) => {
  await assertMayChange(actor, userId);
  const a = await UserRoleCampus.findOne({ where: { id: assignmentId, user_id: userId, is_active: 1 }, include: [{ model: Role, as: 'role', attributes: ['name'] }] });
  if (!a) throw new ApiError(404, 'Role not found on this account');
  if (!ASSIGNABLE.includes(a.role?.name)) throw new ApiError(422, 'A student / guardian role cannot be removed here');
  if (actor?.campusId && !actor.isSuper) {
    if (a.campus_id !== actor.campusId) throw new ApiError(403, 'This role is at another campus');
    campusActorRole(actor, a.role?.name);
  }
  await a.update({ is_active: 0 });
  return { ok: true };
};

// ── New login account (an office account: no staff / student record behind it) ──
// Super Admin: School Admin or a campus role; School Admin: campus roles only. The password is
// typed (or generated on the page) and returned ONCE so it can be given to the person.
// The full name is typed in one box; users keeps first / last name: the last word is the last name.
const splitName = (full) => {
  const words = String(full ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { first: words[0] ?? '', last: '' };
  return { first: words.slice(0, -1).join(' ').slice(0, 80), last: words[words.length - 1].slice(0, 80) };
};

const createAccount = async ({ fullName, gender, username, password, email, phone, role, campusId, allCampuses, actor }) => {
  const name = splitName(fullName);
  if (!name.first) throw new ApiError(422, 'Type the full name');
  const clean = String(username).trim();
  if (clean.length < 3) throw new ApiError(422, 'The username needs at least 3 characters');
  if (!password || String(password).length < 8) throw new ApiError(422, 'The password needs at least 8 characters');
  if (![...ASSIGNABLE, ...GLOBAL_ASSIGNABLE].includes(role)) throw new ApiError(422, 'Choose a role');
  if (GLOBAL_ASSIGNABLE.includes(role) && !actor?.isSuper) throw new ApiError(403, 'Only the Super Admin can create a School Admin account');
  if (actor?.campusId && !actor.isSuper) {
    campusActorRole(actor, role);
    if (allCampuses || (campusId && Number(campusId) !== actor.campusId)) throw new ApiError(403, 'You can create accounts for your own campus only');
    campusId = actor.campusId;
    allCampuses = false;
  }
  if (await User.findOne({ where: { username: clean }, paranoid: false })) throw new ApiError(409, 'This username is already used by another account');
  const mail = email ? String(email).trim().toLowerCase() : null;
  if (mail && await User.findOne({ where: { email: mail }, paranoid: false })) throw new ApiError(409, 'This email is already used by another account');
  const hash = await bcrypt.hash(String(password), SALT_ROUNDS);
  const user = await sequelize.transaction(async (transaction) => {
    const u = await User.create({
      first_name: name.first, last_name: name.last, gender: gender || null,
      username: clean, email: mail, phone: phone ? String(phone).trim() : null, password_hash: hash, is_active: 1,
    }, { transaction });
    await addRole({ userId: u.id, role, campusId, allCampuses, actor, transaction });
    return u;
  });
  tell('accountMade', { userId: user.id, campusId: campusId ? Number(campusId) : null, role }); // never the password
  return { id: user.id, username: user.username, password: String(password) };
};

module.exports = {
  listAccounts, setActive, setUsername, resetPassword, roleOptions, addRole, removeRole, removeGlobalRole,
  createAccount, actorOf, assertMayChange,
};
