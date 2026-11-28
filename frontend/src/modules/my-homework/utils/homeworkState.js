import { parseLocalDate, toLocalDateString } from '@/lib/dateUtils'

// Where a homework stands for the student (the server sends `state`).
export const STATE = {
  todo: { label: 'To do', className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  overdue: { label: 'Not handed in', className: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
  submitted: { label: 'Handed in', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  checked: { label: 'Checked', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
}

export const dayDiff = (iso, today = toLocalDateString()) =>
  Math.round((parseLocalDate(iso) - parseLocalDate(today)) / 86400000)

export const longDay = (iso) =>
  parseLocalDate(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export const shortDay = (iso) =>
  parseLocalDate(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

// "Due today" / "Due tomorrow" / "Due Thu 3 Dec" / "Was due yesterday" / "Was due 3 days ago".
export const dueText = (iso, today) => {
  const d = dayDiff(iso, today)
  if (d === 0) return 'Due today'
  if (d === 1) return 'Due tomorrow'
  if (d > 1) return `Due ${shortDay(iso)}`
  if (d === -1) return 'Was due yesterday'
  return `Was due ${-d} days ago`
}

export const dateHeading = (iso, today) => {
  const d = dayDiff(iso, today)
  if (d === 0) return `Today · ${longDay(iso)}`
  if (d === -1) return `Yesterday · ${longDay(iso)}`
  return longDay(iso)
}

export const addDays = (iso, n) => {
  const d = parseLocalDate(iso)
  d.setDate(d.getDate() + n)
  return toLocalDateString(d)
}

export const MAX_FILE_MB = 10
export const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf,.doc,.docx'
