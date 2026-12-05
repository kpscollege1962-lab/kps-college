export const fileSize = (bytes) => {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const pagesText = (start, end) => (start === end ? `p. ${start}` : `pp. ${start}–${end}`)

export const shortDate = (d) => {
  if (!d) return ''
  const date = new Date(String(d).length <= 10 ? `${d}T00:00:00` : d)
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const todayIso = () => {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Chapter that holds a page (first match), or null
export const chapterOfPage = (chapters = [], page) => chapters.find((c) => page >= c.startPage && page <= c.endPage) ?? null

// A link inside the Lecture pages that keeps the picked campus (?campus=) for School Admin /
// Super Admin without a Working campus.
export const withCampus = (path, campusId, canPick, extra = {}) => {
  const q = new URLSearchParams()
  if (canPick && campusId) q.set('campus', String(campusId))
  for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v))
  const s = q.toString()
  return s ? `${path}?${s}` : path
}
