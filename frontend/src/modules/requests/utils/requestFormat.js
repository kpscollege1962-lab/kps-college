export const REQUEST_KINDS = [
  { value: 'leave', label: 'Leave', hint: 'Apply for leave: the days and the reason.' },
  { value: 'document', label: 'Document', hint: 'Birth certificate, bonafide, character certificate, duplicate SLC…' },
  { value: 'complaint', label: 'Complaint', hint: 'Tell the school office about a problem.' },
]
export const kindLabel = (v) => REQUEST_KINDS.find((k) => k.value === v)?.label ?? v

export const STATUS = {
  pending: { label: 'Pending', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200' },
  in_progress: { label: 'In progress', className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200' },
  approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  resolved: { label: 'Resolved', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  issued: { label: 'Issued', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' },
  rejected: { label: 'Rejected', className: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
}

// what the office may answer, per kind (same as the server)
export const OFFICE_STATUSES = {
  leave: ['pending', 'approved', 'rejected'],
  complaint: ['pending', 'in_progress', 'resolved', 'rejected'],
  document: ['pending', 'in_progress', 'issued', 'rejected'],
}

export const AUDIENCE = { everyone: 'Everyone', students: 'Students', staff: 'Staff' }

export const fmtDay = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '')
export const fmtWhen = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
export const leaveDays = (from, to) => {
  if (!from) return 0
  const a = new Date(`${from}T00:00:00`)
  const b = new Date(`${to || from}T00:00:00`)
  return Math.round((b - a) / 86400000) + 1
}
