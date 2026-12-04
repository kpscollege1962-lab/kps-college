// File uploads. The school keeps every file on its own computer now (see utils/localFiles.js);
// the names stay as they were so the modules did not need to change.
const { saveBuffer, removeFile } = require('./localFiles');

// Saves an uploaded file (multer memory buffer) in uploads/<folder>/ and returns
// { secure_url, public_id } like before.
const uploadBufferToCloudinary = async (buffer, folder, originalName) => saveBuffer(buffer, folder, { originalName });

// Best effort, never throws: a missing file must not block a delete or replace in the database.
// Old Cloudinary ids (from before) are simply left as they are.
const deleteFromCloudinary = async (publicId) => removeFile(publicId);

module.exports = { uploadBufferToCloudinary, deleteFromCloudinary };
