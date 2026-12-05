// Campus pictures (titles, watermark …): saved on the school's own computer under
// uploads/<folder>/<name>-<time>.<ext>. Saving again removes the older copies (no orphans).
const { saveBuffer, removeNamed } = require('./localFiles');

const split = (publicId) => {
  const parts = String(publicId ?? '').split('/').filter(Boolean);
  const name = parts.pop() ?? '';
  return { folder: parts.join('/') || 'campus', name: name.replace(/[^a-zA-Z0-9_]/g, '_') };
};

const uploadImageBuffer = async (buffer, publicId) => {
  const { folder, name } = split(publicId);
  return saveBuffer(buffer, folder, { name });
};

// Deleting a picture that does not exist is harmless.
const deleteImage = async (publicId) => {
  const { folder, name } = split(publicId);
  if (name) removeNamed(folder, name);
  return { result: 'ok' };
};

module.exports = { uploadImageBuffer, deleteImage };
