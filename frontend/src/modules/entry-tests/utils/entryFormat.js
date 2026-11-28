import { parseLocalDate } from '@/lib/dateUtils'

export const TEST_STATUS = {
  open: { label: 'Registration open', className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  closed: { label: 'Test taken · marks entry', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  declared: { label: 'Result declared', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
}
export const STATUS_ORDER = ['open', 'closed', 'declared']

export const DECISION = {
  pending: { label: 'No decision', className: 'text-muted-foreground' },
  admitted: { label: 'Admitted', className: 'text-emerald-700 dark:text-emerald-400 font-semibold' },
  waiting: { label: 'Waiting list', className: 'text-amber-700 dark:text-amber-400' },
  rejected: { label: 'Not admitted', className: 'text-red-600 dark:text-red-400' },
}
export const RESULT = {
  pass: { label: 'Pass', className: 'text-emerald-700 dark:text-emerald-400' },
  fail: { label: 'Fail', className: 'text-red-600 dark:text-red-400' },
  absent: { label: 'Absent', className: 'text-muted-foreground' },
  pending: { label: 'Marks pending', className: 'text-muted-foreground' },
}

export const fmtDate = (d) => (d ? parseLocalDate(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const clock = (t) => {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
export const rupees = (n) => `Rs ${Number(n ?? 0).toLocaleString('en-PK')}`
export const ordinal = (n) => {
  if (!n) return '—'
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}
