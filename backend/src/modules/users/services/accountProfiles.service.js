const { Op } = require('sequelize');
const {
  User, Role, Campus, UserGlobalRole, UserRoleCampus, Staff, Student, Enrollment, ClassGroup, Section, AcademicSession,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');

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
    Staff.findAll({ where: { user_id: ids }, attributes: ['id', 'user_id', 'full_name', 'gender'] }),
    Student.findAll({ where: { user_id: ids }, attributes: ['id', 'user_id', 'full_name', 'gr_no', 'gender'] }),
    AcademicSession.findOne({ where: { status: 'active' } }),
  ]);
  const enrollments = students.length && session ? await Enrollment.findAll({
    where: { student_id: students.map((s) => s.id), session_id: session.id, status: 'active' },
    include: [{ model: ClassGroup, as: 'classGroup', attributes: ['name'] }, { model: Section, as: 'section', attributes: ['name'] }],
  }) : [];

  let rows = users.map((u) => {
    const roles = [
      ...globals.filter((g) => g.user_id === u.id).map((g) => ({ role: g.role?.name, label: ROLE_LABEL[g.role?.name] ?? g.role?.name, campusId: null, campusName: 'All campuses' })),
      ...campusRoles.filter((r) => r.user_id === u.id).map((r) => ({ role: r.role?.name, label: ROLE_LABEL[r.role?.name] ?? r.role?.name, campusId: r.campus_id, campusName: r.campus?.name })),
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
      person: st ? { kind: 'staff', id: st.id, name: st.full_name }
        : pu ? { kind: 'student', id: pu.id, name: pu.full_name, grNo: pu.gr_no, className: en?.classGroup?.name ?? null, sectionName: en?.section?.name ?? null }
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

module.exports = { listAccounts, setActive };
