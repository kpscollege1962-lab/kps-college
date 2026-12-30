import { parseLocalDate } from '@/lib/dateUtils'

export const KINDS = [
  { value: 'test', label: 'Test' },
  { value: 'mid_term', label: 'Mid term' },
  { value: 'final', label: 'Final term' },
  { value: 'other', label: 'Other' },
]
export const kindLabel = (v) => KINDS.find((k) => k.value === v)?.label ?? v

// draft -> scheduled -> marking -> published
export const STATUS = {
  draft: { label: 'Draft', hint: 'Only the exam office sees it. Build the date sheet.', className: 'bg-muted text-muted-foreground' },
  scheduled: { label: 'Date sheet out', hint: 'Students see the date sheet, roll numbers and admit cards. Marks open on each paper\'s date, once it is over.', className: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  marking: { label: 'Marks entry', hint: 'All papers are over: teachers finish their award lists.', className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  published: { label: 'Result published', hint: 'Students see their results. Marks are locked.', className: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
}
export const STATUS_ORDER = ['draft', 'scheduled', 'marking', 'published']

export const FILE_KINDS = [
  { value: 'question', label: 'Question paper', plural: 'Question papers' },
  { value: 'answer_key', label: 'Answer key', plural: 'Answer papers (keys)' },
  { value: 'model', label: 'Model paper', plural: 'Model papers' },
]
export const fileKindLabel = (v) => FILE_KINDS.find((k) => k.value === v)?.label ?? v

export const longDate = (d) => (d ? parseLocalDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '—')
export const shortDate = (d) => (d ? parseLocalDate(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '—')
export const dateRange = (a, b) => {
  if (!a && !b) return 'Dates not set'
  const f = (d) => parseLocalDate(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  if (a && b && a !== b) return `${f(a)} – ${f(b)}`
  return f(a || b)
}

// "08:30" -> "8:30 AM"
export const clock = (t) => {
  if (!t) return ''
  const [h, m] = t.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
export const timeRange = (start, minutes) => {
  if (!start) return ''
  if (!minutes) return clock(start)
  const [h, m] = start.split(':').map(Number)
  const end = h * 60 + m + Number(minutes)
  return `${clock(start)} – ${clock(`${Math.floor(end / 60) % 24}:${end % 60}`)}`
}
export const duration = (minutes) => {
  if (!minutes) return ''
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h ? `${h} hr` : '', m ? `${m} min` : ''].filter(Boolean).join(' ')
}

export const ordinal = (n) => {
  if (!n) return '—'
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

export const marksText = (v) => (v === null || v === undefined ? '' : Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, ''))

// Short subject names on the result sheet (client, 28 Dec 2026): the first three letters of the
// first word + the first letter of the second word ("English Grammar" -> "EngG", "Mathematics" ->
// "Mat", "Geo/His" -> "GeoH"). Two subjects with the same short name get more of the second word.
const cap = (w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '')
const wordsOf = (name) => String(name ?? '').split(/[\s/&.,()+-]+/).filter(Boolean)
export const shortSubject = (name, extra = 0) => {
  const [a = '', b = ''] = wordsOf(name)
  return cap(a.slice(0, 3)) + cap(b.slice(0, 1 + extra))
}
// { paperId: short name } for a list of papers, every name different
export const shortSubjects = (papers) => {
  const out = {}
  const used = new Map()
  for (const p of papers) {
    let extra = 0
    let s = shortSubject(p.subject)
    while (used.has(s) && used.get(s) !== p.subject && extra < 6) { extra += 1; s = shortSubject(p.subject, extra) }
    if (used.has(s) && used.get(s) !== p.subject) s = `${s}${[...used.keys()].filter((k) => k.startsWith(s)).length + 1}`
    used.set(s, p.subject)
    out[p.id] = s || p.subject
  }
  return out
}

// The last rows of a class result sheet (client, 29 Dec 2026): per subject and for the total, the
// number of students who failed, the average percentage and the average marks. Absent = 0 marks
// and failed (as in the result); exempt and marks not entered are left out.
const avg = (list) => (list.length ? Math.round((list.reduce((a, v) => a + v, 0) / list.length) * 100) / 100 : null)
export const sheetFooter = (papers, rows) => {
  const per = {}
  for (const p of papers) {
    const cells = rows.map((r) => r.subjects.find((x) => x.paperId === p.id)).filter((x) => x && x.attendance !== 'exempt')
    const sat = cells.filter((x) => x.attendance === 'absent' || (x.marks !== null && x.marks !== undefined))
    const marks = sat.map((x) => (x.attendance === 'absent' ? 0 : Number(x.marks)))
    per[p.id] = {
      failed: cells.filter((x) => x.passed === false).length,
      avgMarks: avg(marks),
      avgPercent: p.totalMarks > 0 && marks.length ? avg(marks.map((m) => (m / p.totalMarks) * 100)) : null,
    }
  }
  const done = rows.filter((r) => r.result !== 'pending')
  return {
    per,
    total: {
      failed: done.filter((r) => r.result === 'fail').length,
      avgMarks: avg(done.map((r) => Number(r.obtained))),
      avgPercent: avg(done.map((r) => Number(r.percent))),
    },
  }
}

// One subject cell of a result: marks / "Abs" / "Ex" / "…" (not entered).
export const cellText = (s) => {
  if (s.attendance === 'exempt') return 'Ex'
  if (s.attendance === 'absent') return 'Abs'
  if (s.marks === null || s.marks === undefined) return '…'
  return marksText(s.marks)
}

export const RESULT = {
  pass: { label: 'Pass', className: 'text-emerald-700 dark:text-emerald-400' },
  fail: { label: 'Fail', className: 'text-red-600 dark:text-red-400' },
  pending: { label: 'Pending', className: 'text-muted-foreground' },
}

// Gazette serial (step 38): the merit list numbered 1..n in the order of position (default = the
// server's merit order), roll number or GR No.
export const GAZETTE_SERIALS = [
  { value: 'position', label: 'Position' },
  { value: 'roll', label: 'Roll No.' },
  { value: 'grno', label: 'GR No.' },
]
export const orderGazetteRows = (rows, by = 'position') => {
  const list = [...(rows ?? [])]
  const nat = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  const cmpText = (a, b) => (a === b ? 0 : a === null || a === undefined || a === '' ? 1 : b === null || b === undefined || b === '' ? -1 : nat.compare(String(a), String(b)))
  if (by === 'roll') return list.sort((a, b) => cmpText(a.rollNo, b.rollNo))
  if (by === 'grno') return list.sort((a, b) => cmpText(a.student?.grNo, b.student?.grNo))
  return list // the server's merit order: passed by position, then failed, then pending
}
