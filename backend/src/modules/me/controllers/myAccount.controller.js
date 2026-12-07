const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const {
  getMyUser, getMyProfile, updateMyContact, updateMyStaffDetails, updateMyPhoto, changeMyPassword, updateMyAppearance,
} = require('../services/myAccount.service');
const { getUserRoleContexts } = require('../../users/services/users.service');

// ── GET /me/account ─────────────────────────────────────────────────────────────
// The signed-in account as it is NOW (name with its Mr./Miss title, photo, email...). The app
// reads it on every load, so the top bar never shows an old copy saved at login.
// Also the roles as they are NOW (`contexts`): a role given / removed in Users' profile shows
// without signing out and in again.
const accountCtrl = async (req, res) => {
  const [user, contexts] = await Promise.all([getMyUser(req.user.id), getUserRoleContexts(req.user.id)]);
  res.json(ApiResponse.success('Account fetched', { user, contexts }));
};

// ── GET /me/profile ─────────────────────────────────────────────────────────────
const profileCtrl = async (req, res) => {
  res.json(ApiResponse.success('Profile fetched', await getMyProfile(req.user.id)));
};

// ── PATCH /me/contact ───────────────────────────────────────────────────────────
const contactCtrl = async (req, res) => {
  const { email, phone } = matchedData(req, { locations: ['body'], includeOptionals: false });
  const user = await updateMyContact(req.user.id, { email, phone });
  res.json(ApiResponse.success('Contact details saved', { user }));
};

// ── PATCH /me/staff-details (staff only) ────────────────────────────────────────
const staffDetailsCtrl = async (req, res) => {
  const data = matchedData(req, { locations: ['body'], includeOptionals: false });
  const result = await updateMyStaffDetails(req.user.id, data);
  res.json(ApiResponse.success('Your details were saved', result));
};

// ── POST /me/photo (multipart, field "photo") ───────────────────────────────────
const photoCtrl = async (req, res) => {
  const user = await updateMyPhoto(req.user.id, req.file);
  res.json(ApiResponse.success('Photo saved', { user }));
};

// ── POST /me/password ───────────────────────────────────────────────────────────
const passwordCtrl = async (req, res) => {
  const { currentPassword, newPassword } = matchedData(req, { locations: ['body'] });
  await changeMyPassword(req.user.id, { currentPassword, newPassword });
  res.json(ApiResponse.success('Password changed'));
};

// ── PATCH /me/appearance ────────────────────────────────────────────────────────
const appearanceCtrl = async (req, res) => {
  const appearance = await updateMyAppearance(req.user.id, matchedData(req, { locations: ['body'] }));
  res.json(ApiResponse.success('Appearance saved', { appearance }));
};

module.exports = { appearance: appearanceCtrl, account: accountCtrl, profile: profileCtrl, contact: contactCtrl, staffDetails: staffDetailsCtrl, photo: photoCtrl, password: passwordCtrl };
