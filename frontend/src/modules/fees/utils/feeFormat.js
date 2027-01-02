// Formatting and labels shared by the fee screens.

export const rupees = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100
  const s = Math.abs(v).toLocaleString('en-PK', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })
  return `${v < 0 ? '-' : ''}Rs ${s}`
}

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const CHALLAN_STATUS = {
  unpaid:    { label: 'Unpaid',    className: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' },
  partial:   { label: 'Part paid', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  paid:      { label: 'Paid',      className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  carried:   { label: 'Carried forward', className: 'bg-muted text-muted-foreground' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground line-through' },
  overdue:   { label: 'Overdue',   className: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300' },
}

export const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank deposit / transfer' },
  { value: 'online', label: 'Online (JazzCash, Easypaisa…)' },
  { value: 'cheque', label: 'Cheque' },
]
export const methodLabel = (v) => METHODS.find((m) => m.value === v)?.label ?? v

export const CONCESSION_KINDS = [
  { value: 'sibling', label: 'Sibling' },
  { value: 'medical', label: 'Medical leave' },
  { value: 'need', label: 'Need-based' },
  { value: 'staff_child', label: 'Staff child' },
  { value: 'merit', label: 'Merit' },
  { value: 'other', label: 'Other' },
]
// Fee head "Charged": monthly / once a year / one time (fines, step 55: the next challan only)
export const FREQUENCIES = [
  { value: 'monthly', label: 'Every month' },
  { value: 'yearly', label: 'Once a year (first challan of the session)' },
  { value: 'once', label: 'One time (the next challan only)' },
]
export const frequencyTag = (f) => (f === 'yearly' ? 'once a year' : f === 'once' ? 'one time' : null)
// Generate challans → Brothers / sisters: separate, or one family challan by father (same father
// CNIC + father name) / by guardian (guardian account or phone). Sent as { siblings, familyBasis }.
export const siblingsBody = (v) => (v === 'separate' ? { siblings: 'separate' } : { siblings: 'family', familyBasis: v })
export const kindLabel = (v) => CONCESSION_KINDS.find((k) => k.value === v)?.label ?? v
// temporary concessions: any reason but sibling (the sibling concession is permanent)
export const TEMP_KINDS = CONCESSION_KINDS.filter((k) => k.value !== 'sibling')

// 'YYYY-MM' -> 'Feb 2027'; a range 'Feb – Apr 2027' / 'Dec 2026 – Feb 2027'
export const monthText = (v) => {
  if (!v) return ''
  const [y, m] = String(v).split('-').map(Number)
  return `${MONTH_NAMES[m - 1]?.slice(0, 3) ?? ''} ${y}`
}
export const monthRangeText = (from, to) => {
  if (!from) return ''
  if (!to || from === to) return monthText(from)
  return from.slice(0, 4) === to.slice(0, 4)
    ? `${MONTH_NAMES[Number(from.slice(5, 7)) - 1].slice(0, 3)} – ${monthText(to)}`
    : `${monthText(from)} – ${monthText(to)}`
}
export const CONCESSION_STATE = {
  active:   { label: 'Running',  className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  upcoming: { label: 'Upcoming', className: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  ended:    { label: 'Ended',    className: 'bg-muted text-muted-foreground' },
  off:      { label: 'Switched off', className: 'bg-muted text-muted-foreground' },
}

export const concessionText = (c) =>
  `${c.mode === 'percent' ? `${c.value}%` : rupees(c.value)} off ${c.feeHeadName ?? 'all monthly fees'}`

export const longDate = (iso) => {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// Separate challans (step 67): a fee head's "Challan group" (Transport, Examination, Fines …) puts it
// on a challan of its own. '' = the main fee challan.
export const CHALLAN_GROUP_SUGGESTIONS = ['Transport', 'Examination', 'Fines']
export const groupName = (g) => g || 'Main fee'
// "Jan 2027" for the main fee challan, "Jan 2027 · Transport" for a separate one
export const periodOf = (c) => (c?.group ? `${c.period} · ${c.group}` : c?.period ?? '')
// An old due = an unpaid challan of the session a student was promoted from, collected with the new
// ones (`fromSession`). It prints as it was billed: the class and enrollment of that session.
export const asBilled = (c) => (c?.fromSession && c.billedEnrollmentId ? { ...c, enrollmentId: c.billedEnrollmentId, class: c.billedClass } : c)
// the printed title: "FEE CHALLAN" / "TRANSPORT CHALLAN"
export const challanTitle = (c, word = 'FEE CHALLAN') => (c?.group ? `${String(c.group).toUpperCase()} CHALLAN` : word)
