const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const {
  sequelize, User, Staff, StaffPhone, StaffQualification, StaffPosting, Campus,
  Student, StudentContact, Enrollment, ClassGroup, Section, AcademicSession,
} = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { saveAccountPhoto } = require('../../../utils/personPhoto');
const { saveStaffDetails } = require('../../staff/services/staff.service');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

// Everything here is for the signed-in account only: the person is always found from
// req.user.id, never from anything the client sends.

const getMyUser = async (userId) => {
  const user = await User.findByPk(userId, { attributes: { exclude: ['password_hash'] } });
  if (!user) throw new ApiError(404, 'Your account was not found');
  return user;
};

const findMyStaff = (userId, transaction) =>
  Staff.findOne({
    where: { user_id: userId },
    include: [
      { model: StaffPhone, as: 'phones' },
      { model: StaffQualification, as: 'qualifications' },
      {
        model: StaffPosting, as: 'postings', required: false, where: { is_active: 1 },
        include: [{ model: Campus, as: 'campus', attributes: ['id', 'name'] }],
      },
    ],
    order: [[{ model: StaffPhone, as: 'phones' }, 'is_primary', 'DESC']],
    transaction,
  });

const findMyStudent = (userId) =>
  Student.findOne({
    where: { user_id: userId },
    include: [
      { model: StudentContact, as: 'contacts' },
      {
        model: Enrollment, as: 'enrollments', required: false, where: { status: 'active' },
        include: [
          { model: ClassGroup, as: 'classGroup', attributes: ['id', 'name', 'level'] },
          { model: Section, as: 'section', attributes: ['id', 'name'] },
          { model: AcademicSession, as: 'session', attributes: ['id', 'name'] },
        ],
      },
    ],
    order: [[{ model: StudentContact, as: 'contacts' }, 'is_primary', 'DESC']],
  });

// ── My Profile: the account plus the staff or student record behind it (read-only) ──
const getMyProfile = async (userId) => {
  const [user, staff, student] = await Promise.all([getMyUser(userId), findMyStaff(userId), findMyStudent(userId)]);
  return { user, staff, student };
};

// ── Settings: email and phone ───────────────────────────────────────────────────
// Kept the same on the staff record (email, primary phone) for staff accounts.
const updateMyContact = async (userId, { email, phone }) => {
  const user = await getMyUser(userId);
  const nextEmail = email === undefined ? undefined : (email || null);
  const nextPhone = phone === undefined ? undefined : (phone || null);

  if (nextEmail) {
    const taken = await User.findOne({ where: { email: nextEmail, id: { [Op.ne]: userId } } });
    if (taken) throw new ApiError(409, 'This email is already used by another account');
  }

  await sequelize.transaction(async (transaction) => {
    await user.update({
      ...(nextEmail !== undefined && { email: nextEmail }),
      ...(nextPhone !== undefined && { phone: nextPhone }),
    }, { transaction });

    const staff = await findMyStaff(userId, transaction);
    if (!staff) return;
    if (nextEmail !== undefined) await staff.update({ email: nextEmail }, { transaction });
    if (nextPhone) {
      const primary = staff.phones.find((p) => p.is_primary) ?? staff.phones[0];
      if (primary) await primary.update({ phone: nextPhone }, { transaction });
      else await StaffPhone.create({ staff_id: staff.id, label: 'Mobile', phone: nextPhone, is_primary: 1 }, { transaction });
    }
  });

  return getMyUser(userId);
};

// ── Settings: a staff member edits their own details ──────────────────────────────
// Name, CNIC, gender, date of birth, father name, initials, marital status, address, email,
// phones and qualifications (the office's employment details are not touched). Staff only: an
// account without a staff record (students, admin-only accounts) gets 403.
// The login account is kept in step: first / last name, gender, email, phone (the primary
// phone) and the username when it is the old CNIC (teachers sign in with their CNIC).
const splitName = (fullName) => {
  const [firstName, ...rest] = String(fullName ?? '').trim().split(/\s+/);
  return { firstName, lastName: rest.join(' ') || firstName };
};

const updateMyStaffDetails = async (userId, data) => {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'Your account was not found');
  const staff = await Staff.findOne({ where: { user_id: userId } });
  if (!staff) throw new ApiError(403, 'Only staff members can edit their details here');

  const nextEmail = data.email !== undefined ? (data.email || null) : undefined;
  if (nextEmail) {
    const taken = await User.findOne({ where: { email: nextEmail, id: { [Op.ne]: userId } } });
    if (taken) throw new ApiError(409, 'This email is already used by another account');
  }

  const oldCnic = staff.cnic;
  const moveUsername = data.cnic !== undefined && data.cnic !== oldCnic && user.username === oldCnic;
  if (moveUsername) {
    const taken = await User.findOne({ where: { username: data.cnic, id: { [Op.ne]: userId } } });
    if (taken) throw new ApiError(409, 'This CNIC is already used to sign in by another account');
  }

  await saveStaffDetails(staff.id, { ...data, ...(nextEmail !== undefined && { email: nextEmail }) }, {
    afterSave: async (saved, transaction) => {
      const { firstName, lastName } = splitName(saved.getDataValue('full_name'));
      const primary = await StaffPhone.findOne({
        where: { staff_id: saved.id }, order: [['is_primary', 'DESC'], ['id', 'ASC']], transaction,
      });
      await user.update({
        first_name: firstName,
        last_name: lastName,
        gender: saved.gender,
        ...(nextEmail !== undefined && { email: nextEmail }),
        ...(data.phones !== undefined && { phone: primary?.phone ?? null }),
        ...(moveUsername && { username: data.cnic }),
      }, { transaction });
    },
  });

  return { user: await getMyUser(userId), usernameChanged: moveUsername };
};

// ── Settings: profile photo ─────────────────────────────────────────────────────
const updateMyPhoto = async (userId, file) => {
  if (!file) throw new ApiError(422, 'Choose a photo to upload');
  if (!PHOTO_TYPES.includes(file.mimetype)) throw new ApiError(422, 'The photo must be a JPG, PNG or WebP image');
  await getMyUser(userId);
  // the person behind the account (staff / student) shares the photo; see saveAccountPhoto
  await saveAccountPhoto(userId, file);
  return getMyUser(userId);
};

// ── Settings: password ──────────────────────────────────────────────────────────
const changeMyPassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'Your account was not found');
  const ok = await bcrypt.compare(currentPassword, user.password_hash);
  if (!ok) throw new ApiError(422, 'Your current password is not correct');
  if (currentPassword === newPassword) throw new ApiError(422, 'The new password must be different from the current one');
  await user.update({ password_hash: await bcrypt.hash(newPassword, SALT_ROUNDS) });
};

// ── Settings: appearance (light / dark, glass / soft / classic, colours) ────────────────────────
const updateMyAppearance = async (userId, { theme, style, palette }) => {
  const user = await getMyUser(userId);
  await user.update({ appearance: { theme, style, palette } });
  return user.appearance;
};

module.exports = {
  getMyUser, getMyProfile, updateMyContact, updateMyStaffDetails, updateMyPhoto, changeMyPassword, updateMyAppearance,
};
