// Lecture → Syllabus helpers (months, states).

// 'YYYY-MM-DD' -> 'YYYY-MM' (for <input type="month">)
export const toMonth = (d) => (d ? String(d).slice(0, 7) : '')
export const monthStart = (m) => (m ? `${m}-01` : null)
export const monthEnd = (m) => {
  if (!m) return null
  const [y, mo] = m.split('-').map(Number)
  const last = new Date(y, mo, 0).getDate()
  return `${m}-${String(last).padStart(2, '0')}`
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthLabel = (d) => {
  if (!d) return ''
  const [y, m] = String(d).split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}
// "Apr 2026" or "Apr – May 2026" or "Dec 2026 – Jan 2027"
export const periodText = (start, end) => {
  if (!start && !end) return ''
  if (!start || !end) return monthLabel(start || end)
  const a = monthLabel(start)
  const b = monthLabel(end)
  if (a === b) return a
  const [ay] = String(start).split('-')
  const [by] = String(end).split('-')
  return ay === by ? `${a.split(' ')[0]} – ${b}` : `${a} – ${b}`
}

// the months of a session ('YYYY-MM' list), from its dates (fallback: Apr .. Mar around today)
export const sessionMonths = (session) => {
  let start = toMonth(session?.startDate)
  let end = toMonth(session?.endDate)
  if (!start || !end || end < start) {
    const now = new Date()
    const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
    start = `${y}-04`
    end = `${y + 1}-03`
  }
  const out = []
  let [y, m] = start.split('-').map(Number)
  while (out.length < 24) {
    const cur = `${y}-${String(m).padStart(2, '0')}`
    out.push(cur)
    if (cur >= end) break
    m += 1
    if (m > 12) { m = 1; y += 1 }
  }
  return out
}

export const STATE = {
  done: { label: 'Done', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  behind: { label: 'Behind', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  current: { label: 'This month', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  upcoming: { label: 'Coming', cls: 'bg-muted text-muted-foreground' },
}
export const STATUS = {
  draft: { label: 'Draft', cls: 'bg-muted text-muted-foreground' },
  submitted: { label: 'Waiting for approval', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  approved: { label: 'Approved', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
}
