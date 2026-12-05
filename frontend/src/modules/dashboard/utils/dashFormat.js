// Small labels for the Home dashboards.
const toDate = (iso) => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const dayLabel  = (iso) => toDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) // 25 Nov
export const dayTitle  = (iso) => toDate(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
export const percent   = (v) => (v == null ? '–' : `${Math.round(Number(v) * 10) / 10}%`)

export const LEVEL_LABEL = {
  pre_primary: 'Pre-Primary',
  primary: 'Primary',
  middle: 'Middle',
  secondary: 'Secondary',
  higher_secondary: 'Higher Secondary',
}

// attendance parts in a fixed order with the reserved status colours (late = amber with dark ink)
export const attendanceParts = (a) => [
  { key: 'present', name: 'Present', value: a?.present ?? 0, color: 'var(--viz-good)' },
  { key: 'late', name: 'Late', value: a?.late ?? 0, color: 'var(--viz-warn)', dark: true },
  { key: 'leave', name: 'Leave', value: a?.leave ?? 0, color: 'var(--viz-neutral)' },
  { key: 'absent', name: 'Absent', value: a?.absent ?? 0, color: 'var(--viz-crit)' },
]
