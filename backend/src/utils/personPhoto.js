// Photos of people (students, staff): one passport photo per person, saved locally under
// uploads/photos/<folder>/. The browser removes the background and sends a white-background JPG
// (see the frontend's PhotoUploadDialog); here only the picture type is checked.
//
// A person with a sign-in account (user_id) shares the photo with that account (users.profile_photo),
// so the top bar, Settings, profiles and printed cards all show the same picture.
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const ApiError = require('./ApiError');
const { ROOT, saveBuffer, removeFile, extOf } = require('./localFiles');
const { User, Staff, Student } = require('../models');

const IMAGE_EXT = ['jpg', 'png', 'webp'];

// multer for a photo: memory, 5 MB, field "photo"
const photoUpload = (req, res, next) => multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
}).single('photo')(req, res, (err) => {
  if (!err) return next();
  if (err.code === 'LIMIT_FILE_SIZE') return next(new ApiError(422, 'The photo must be under 5 MB'));
  return next(new ApiError(422, err.message));
});

const checkImage = (file) => {
  if (!file?.buffer?.length) throw new ApiError(422, 'Choose a photo to upload');
  if (!IMAGE_EXT.includes(extOf(file.buffer, ''))) throw new ApiError(422, 'The photo must be a JPG, PNG or WebP picture'); // by its bytes, never the name
};

// Save a new photo on a Student / Staff record (old local photo removed).
const savePersonPhoto = async (record, file, folder) => {
  checkImage(file);
  let saved;
  try {
    saved = saveBuffer(file.buffer, `photos/${folder}`, { originalName: file.originalname });
  } catch (err) {
    throw new ApiError(500, `The photo could not be saved: ${err.code || err.message}`);
  }
  const old = record.photo_public_id;
  await record.update({ photo_url: saved.url, photo_public_id: saved.public_id });
  if (record.user_id) await User.update({ profile_photo: saved.url }, { where: { id: record.user_id } });
  if (old && old !== saved.public_id) removeFile(old);
  return record;
};

const removePersonPhoto = async (record) => {
  const { photo_url: url, photo_public_id: old } = record;
  await record.update({ photo_url: null, photo_public_id: null });
  if (record.user_id && url) await User.update({ profile_photo: null }, { where: { id: record.user_id, profile_photo: url } });
  if (old) removeFile(old);
  return record;
};

// Give a person a COPY of another local photo (an admitted entry-test applicant's photo becomes the
// student's photo). Best effort: a missing file just leaves the person without a photo.
const copyPhotoTo = async (record, publicId, folder) => {
  try {
    if (!publicId || !String(publicId).startsWith('local:')) return false;
    const abs = path.resolve(ROOT, String(publicId).slice('local:'.length));
    if (!abs.startsWith(path.resolve(ROOT) + path.sep)) return false;
    const buffer = fs.readFileSync(abs);
    await savePersonPhoto(record, { buffer, originalname: path.basename(abs) }, folder);
    return true;
  } catch (err) {
    console.warn(`Photo not copied: ${err.message}`);
    return false;
  }
};

// The photo of a sign-in ACCOUNT (Settings for oneself, Users' profile for Super Admin): when a
// staff member / student stands behind the account, the photo is theirs (shared with the account);
// an account without a person (school-admin, campus-admin ...) keeps it on users.profile_photo.
const personOfUser = async (userId) => {
  const staff = await Staff.findOne({ where: { user_id: userId } });
  if (staff) return { person: staff, folder: 'staff' };
  const student = await Student.findOne({ where: { user_id: userId } });
  return student ? { person: student, folder: 'students' } : null;
};

const localIdOf = (url) => {
  const m = /^\/uploads\/([^?#]+)/.exec(String(url ?? ''));
  return m ? `local:${m[1]}` : null;
};

const saveAccountPhoto = async (userId, file) => {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'Account not found');
  const owner = await personOfUser(userId);
  if (owner) {
    await savePersonPhoto(owner.person, file, owner.folder);
    return User.findByPk(userId);
  }
  checkImage(file);
  let saved;
  try {
    saved = saveBuffer(file.buffer, 'photos/users', { originalName: file.originalname });
  } catch (err) {
    throw new ApiError(500, `The photo could not be saved: ${err.code || err.message}`);
  }
  const old = localIdOf(user.profile_photo);
  await user.update({ profile_photo: saved.url });
  if (old && old !== saved.public_id && old.startsWith('local:photos/users/')) removeFile(old);
  return user;
};

const removeAccountPhoto = async (userId) => {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'Account not found');
  const owner = await personOfUser(userId);
  if (owner) {
    await removePersonPhoto(owner.person);
    await user.update({ profile_photo: null });
    return user;
  }
  const old = localIdOf(user.profile_photo);
  await user.update({ profile_photo: null });
  if (old && old.startsWith('local:photos/users/')) removeFile(old);
  return user;
};

module.exports = { photoUpload, checkImage, savePersonPhoto, removePersonPhoto, copyPhotoTo, saveAccountPhoto, removeAccountPhoto };
