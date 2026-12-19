export const rs = (n) => `Rs ${Number(n ?? 0).toLocaleString('en-PK', { maximumFractionDigits: 2 })}`
export const fmtDay = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const COPY_STATUS = {
  available: ['Available', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'],
  issued: ['Lent out', 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200'],
  lost: ['Lost', 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'],
  damaged: ['Damaged', 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'],
  withdrawn: ['Withdrawn', 'bg-muted text-muted-foreground'],
}
export const FINE_STATUS = {
  unpaid: ['Unpaid', 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'],
  paid: ['Paid', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'],
  waived: ['Waived', 'bg-muted text-muted-foreground'],
}
export const loanState = (l) => (!l.open ? 'Returned' : l.overdue ? 'Overdue' : 'On loan')
