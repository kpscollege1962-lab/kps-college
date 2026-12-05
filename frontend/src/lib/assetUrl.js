import APP_CONFIG from './config'

// Uploaded files (photos, titles, watermarks, PDFs …) are stored on the backend and saved in the
// database as "/uploads/...". They are loaded from the SAME address as the API (VITE_API_BASE_URL):
// whatever computer can reach the API can reach the files, without depending on the frontend
// server forwarding /uploads (which fails when the app is opened in another way).
// Old Cloudinary links (https://...) pass through unchanged.
const API_ORIGIN = (() => {
  try {
    return new URL(APP_CONFIG.API_BASE_URL || '/', window.location.href).origin
  } catch {
    return ''
  }
})()

const isUpload = (v) => typeof v === 'string' && v.startsWith('/uploads/')

export const assetUrl = (p) => (!p ? null : isUpload(p) ? `${API_ORIGIN}${p}` : p)

// Every "/uploads/..." string inside an API answer becomes a full link (used by lib/api.js).
export const absolutizeUploads = (value, depth = 0) => {
  if (depth > 30 || value === null || value === undefined) return value
  if (isUpload(value)) return `${API_ORIGIN}${value}`
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) value[i] = absolutizeUploads(value[i], depth + 1)
    return value
  }
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    for (const k of Object.keys(value)) value[k] = absolutizeUploads(value[k], depth + 1)
  }
  return value
}
