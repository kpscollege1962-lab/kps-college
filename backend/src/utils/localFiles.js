const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Files (photos, PDFs, Word files) are kept on the school's own computer, in
// backend/src/public/uploads/<folder>/…, served by app.js at /uploads/… (the frontend forwards
// /uploads to the backend). What is stored in the database:
//   url       = '/uploads/<folder>/<file>'
//   public_id = 'local:<folder>/<file>'   (old Cloudinary ids have no 'local:' and are left alone)

const ROOT = path.join(__dirname, '..', 'public', 'uploads');

// The kind of file from its first bytes (the browser's name is not trusted).
const extOf = (buffer, originalName) => {
  const b = buffer.subarray(0, 12);
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return 'png';
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('ascii', 0, 4) === '%PDF') return 'pdf';
  if (b.toString('ascii', 0, 3) === 'GIF') return 'gif';
  if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'doc';
  if (b[0] === 0x50 && b[1] === 0x4b) return 'docx';
  const fromName = String(originalName ?? '').split('.').pop()?.toLowerCase();
  return /^[a-z0-9]{1,5}$/.test(fromName ?? '') ? fromName : 'bin';
};

const cleanFolder = (folder) => String(folder || 'misc').replace(/[^a-zA-Z0-9/_-]/g, '').replace(/\.\.+/g, '').replace(/^\/+|\/+$/g, '') || 'misc';

// Save a buffer. `name` (optional) = a fixed file name without extension, so saving again
// replaces it (campus logos); otherwise a new unique name.
const saveBuffer = (buffer, folder, { name, originalName } = {}) => {
  const dir = cleanFolder(folder);
  const ext = extOf(buffer, originalName);
  const base = name ? String(name).replace(/[^a-zA-Z0-9_-]/g, '_') : `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const file = `${base}.${ext}`;
  const abs = path.join(ROOT, dir, file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  // a fixed name may exist with another extension: remove those first
  if (name) {
    for (const f of fs.readdirSync(path.dirname(abs))) if (f.startsWith(`${base}.`) && f !== file) fs.rmSync(path.join(path.dirname(abs), f), { force: true });
  }
  fs.writeFileSync(abs, buffer);
  const rel = `${dir}/${file}`;
  return { secure_url: `/uploads/${rel}?v=${Date.now().toString(36)}`, url: `/uploads/${rel}`, public_id: `local:${rel}`, bytes: buffer.length, format: ext };
};

// Delete a saved file (only our own 'local:' files, and only inside the uploads folder).
const removeFile = (publicId) => {
  if (!publicId || !String(publicId).startsWith('local:')) return false;
  const abs = path.resolve(ROOT, String(publicId).slice('local:'.length));
  if (!abs.startsWith(path.resolve(ROOT) + path.sep)) return false;
  try { fs.rmSync(abs, { force: true }); return true; } catch { return false; }
};

module.exports = { ROOT, saveBuffer, removeFile, extOf };
