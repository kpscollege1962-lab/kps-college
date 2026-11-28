export { rupees, longDate, MONTH_NAMES } from '@/modules/fees/utils/feeFormat'

export const EXPENSE_STATUS = {
  pending:   { label: 'Waiting approval', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  approved:  { label: 'Approved', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  rejected:  { label: 'Rejected', className: 'bg-muted text-muted-foreground' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground line-through' },
}
export const RUN_STATUS = {
  draft:     { label: 'Draft', className: 'bg-muted text-foreground' },
  approved:  { label: 'Approved, not paid', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  paid:      { label: 'Paid', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground line-through' },
}

const pad = (n) => String(n).padStart(2, '0')
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const monthBounds = (offset = 0) => {
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1)
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  return { from: ymd(first), to: ymd(last) }
}
export const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '')

export const sumLines = (lines) => (lines ?? []).reduce((s, l) => s + (Number(l.amount) || 0), 0)
