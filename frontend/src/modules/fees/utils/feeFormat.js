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
  { value: 'staff_child', label: 'Staff child' },
  { value: 'merit', label: 'Merit' },
  { value: 'need', label: 'Need-based' },
  { value: 'other', label: 'Other' },
]
export const kindLabel = (v) => CONCESSION_KINDS.find((k) => k.value === v)?.label ?? v

export const concessionText = (c) =>
  `${c.mode === 'percent' ? `${c.value}%` : rupees(c.value)} off ${c.feeHeadName ?? 'all monthly fees'}`

export const longDate = (iso) => {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
