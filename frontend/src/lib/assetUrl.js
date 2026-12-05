// Link to an uploaded file. Old Cloudinary links (https://...) pass through. Files saved on the
// school's computer are "/uploads/..." and stay RELATIVE: the browser asks the frontend's own
// address, which forwards /uploads to the backend (vite.config.js). So they work on every
// computer of the network whatever VITE_API_ORIGIN says.
export const assetUrl = (p) => (!p ? null : p)
