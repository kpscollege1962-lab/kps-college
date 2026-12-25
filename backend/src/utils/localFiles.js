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

// Save a buffer. `name` (optional) = a fixed base name (campus titles / watermark): the new file
// gets `<name>-<time>.<ext>` and older copies of that name are removed afterwards. A new name on
// every save means a picture that Windows still has open (a browser download, antivirus scan) is
// never overwritten, and a removal that fails is only skipped, never an error.
const saveBuffer = (buffer, folder, { name, originalName } = {}) => {
  if (!buffer || !buffer.length) throw new Error('The file is empty');
  const dir = cleanFolder(folder);
  const ext = extOf(buffer, originalName);
  const stamp = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const base = name ? String(name).replace(/[^a-zA-Z0-9_]/g, '_') : null;
  const file = base ? `${base}-${stamp}.${ext}` : `${stamp}.${ext}`;
  const absDir = path.join(ROOT, dir);
  const abs = path.join(absDir, file);
  fs.mkdirSync(absDir, { recursive: true });
  fs.writeFileSync(abs, buffer);
  if (base) removeNamed(dir, base, file);
  const rel = `${dir}/${file}`;
  return { secure_url: `/uploads/${rel}`, url: `/uploads/${rel}`, public_id: `local:${rel}`, bytes: buffer.length, format: ext };
};

// Big uploads (course PDFs up to 200 MB) are written by multer to TEMP_DIR on disk, never held in
// memory; saveTempFile moves such a file into the uploads folder (same checks as saveBuffer).
const TEMP_DIR = path.join(__dirname, '..', '..', 'tmp-uploads');
const headOfFile = (file, n = 12) => {
  if (file?.buffer) return file.buffer.subarray(0, n);
  const fd = fs.openSync(file.path, 'r');
  try { const b = Buffer.alloc(n); const read = fs.readSync(fd, b, 0, n, 0); return b.subarray(0, read); } finally { fs.closeSync(fd); }
};
const saveTempFile = (tmpPath, folder, { originalName } = {}) => {
  const size = fs.statSync(tmpPath).size;
  if (!size) throw new Error('The file is empty');
  const dir = cleanFolder(folder);
  const ext = extOf(headOfFile({ path: tmpPath }), originalName);
  const file = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const absDir = path.join(ROOT, dir);
  const abs = path.join(absDir, file);
  fs.mkdirSync(absDir, { recursive: true });
  try { fs.renameSync(tmpPath, abs); } catch (err) {
    if (err.code !== 'EXDEV') throw err;
    fs.copyFileSync(tmpPath, abs); fs.rmSync(tmpPath, { force: true });
  }
  const rel = `${dir}/${file}`;
  return { secure_url: `/uploads/${rel}`, url: `/uploads/${rel}`, public_id: `local:${rel}`, bytes: size, format: ext };
};
// An uploaded file (memory buffer or temp file on disk) saved into the uploads folder.
const saveUpload = (file, folder, opts = {}) => (file.buffer ? saveBuffer(file.buffer, folder, opts) : saveTempFile(file.path, folder, opts));
const removeTemp = (file) => { if (file?.path) { try { fs.rmSync(file.path, { force: true }); } catch { /* already moved */ } } };

// Remove every saved copy of a fixed name (`<base>.<ext>` from older versions, `<base>-<time>.<ext>`)
// except `keep`. Best effort: a file that cannot be removed now is left behind.
const removeNamed = (folder, base, keep = null) => {
  const absDir = path.join(ROOT, cleanFolder(folder));
  let files = [];
  try { files = fs.readdirSync(absDir); } catch { return; }
  for (const f of files) {
    if (f === keep) continue;
    if (!f.startsWith(`${base}.`) && !(f.startsWith(`${base}-`) && /^\d/.test(f.slice(base.length + 1)))) continue;
    try { fs.rmSync(path.join(absDir, f), { force: true }); } catch (err) { console.warn(`Could not remove old file ${f}: ${err.code || err.message}`); }
  }
};

// Does a stored '/uploads/...' link still have its file? (Other links: not checked → true.)
const uploadExists = (url) => {
  const m = /^\/uploads\/([^?#]+)/.exec(String(url ?? ''));
  if (!m) return true;
  let rel;
  try { rel = decodeURIComponent(m[1]); } catch { return false; }
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(path.resolve(ROOT) + path.sep)) return false;
  try { return fs.statSync(abs).isFile(); } catch { return false; }
};

// Delete a saved file (only our own 'local:' files, and only inside the uploads folder).
const removeFile = (publicId) => {
  if (!publicId || !String(publicId).startsWith('local:')) return false;
  const abs = path.resolve(ROOT, String(publicId).slice('local:'.length));
  if (!abs.startsWith(path.resolve(ROOT) + path.sep)) return false;
  try { fs.rmSync(abs, { force: true }); return true; } catch { return false; }
};

module.exports = { ROOT, TEMP_DIR, saveBuffer, saveTempFile, saveUpload, removeTemp, headOfFile, removeFile, removeNamed, uploadExists, extOf };
