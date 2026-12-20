import { supOrdinal } from '@/lib/classOrdinal'
// Small helpers for the public website.

export const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About' },
  { to: '/admissions', label: 'Admissions' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/announcements', label: 'Announcements' },
  { to: '/contact', label: 'Campuses & contact' },
]

const toDate = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const niceDate = (iso) => (iso ? toDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
export const shortDay = (iso) => (iso ? toDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '')
export const weekday = (iso) => (iso ? toDate(iso).toLocaleDateString('en-GB', { weekday: 'long' }) : '')
export const niceTime = (hhmm) => {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
export const rupees = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK')}`
export const telHref = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`
// 0348-1234567 → https://wa.me/923481234567
export const waHref = (phone) => {
  const d = String(phone).replace(/\D/g, '')
  return `https://wa.me/${d.startsWith('0') ? `92${d.slice(1)}` : d}`
}
// "3" / "3rd" → "3ʳᵈ" (superscript ordinal, like every class name), other class names as they are
export const className = (name) => {
  const t = String(name ?? '').trim()
  if (!/^\d+$/.test(t)) return supOrdinal(t)
  const n = Number(t)
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th')
  return supOrdinal(`${n}${s}`)
}
// An announcement link: a page of this site (/admissions) or a full web address.
export const isInternal = (url) => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')

// A picture whose file is missing or broken hides its whole tile instead of showing a broken icon.
export const hideTileOnError = (e) => {
  const tile = e.currentTarget.closest('[data-tile]')
  if (tile) tile.style.display = 'none'
}
