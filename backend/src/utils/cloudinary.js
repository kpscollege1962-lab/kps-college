// Campus pictures (titles, watermark …): saved on the school's own computer under
// uploads/<publicId>.<ext>. The same publicId replaces the old picture (no orphans).
const { saveBuffer, removeFile } = require('./localFiles');

const uploadImageBuffer = async (buffer, publicId) => {
  const parts = String(publicId).split('/');
  const name = parts.pop();
  return saveBuffer(buffer, parts.join('/') || 'campus', { name });
};

// Deleting a picture that does not exist is harmless.
const deleteImage = async (publicId) => {
  const parts = String(publicId ?? '').split('/');
  if (!parts.length) return { result: 'not found' };
  const dir = require('path').join(require('./localFiles').ROOT, ...parts.slice(0, -1));
  const base = parts[parts.length - 1];
  try {
    for (const f of require('fs').readdirSync(dir)) if (f.startsWith(`${base}.`)) removeFile(`local:${[...parts.slice(0, -1), f].join('/')}`);
  } catch { /* folder missing: nothing to delete */ }
  return { result: 'ok' };
};

module.exports = { uploadImageBuffer, deleteImage };
