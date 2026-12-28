// Readable words for the activity log (modules = the first part of the address after the campus).
const MODULES = {
  'sign-in': 'Sign-in', students: "Students' profile", staff: "Staff's profile", enrollments: 'Enrollments', users: "Users' profile",
  'fee-challans': 'Fee challans', 'fee-collection': 'Collect fee', 'fee-concessions': 'Fee concessions', 'fee-settings': 'Fee settings',
  'fee-class-setup': 'Fee setup', 'fee-heads': 'Fee heads', 'student-fees': 'Student fees', 'fee-opening-balances': 'Old dues',
  'fee-clearance': 'Fee clearance', 'fee-reports': 'Fee reports', finance: 'Accounts / finance', exams: 'Examination', 'school-exams': 'School exams',
  'class-tests': 'Class tests', 'exam-content': 'Question bank / papers', 'exam-rooms': 'Exam rooms', 'subject-papers': 'Exam subjects',
  'entry-tests': 'Entry tests', attendance: 'Attendance', timetable: 'Timetable', rota: 'Rota', homework: 'Homework', 'homework-quotes': 'Quote of the day',
  lecture: 'Lecture', library: 'Library', cards: 'Cards & certificates', photos: 'Photos', notices: 'Notices', announcements: 'Announcements',
  'student-requests': "Students' requests", discipline: 'Discipline', promotion: 'Promotion', signatures: 'Signatures', classes: 'Classes',
  sections: 'Sections', subjects: 'Subjects', 'academic-sessions': 'Sessions', campuses: 'Campuses', 'school-settings': 'School settings',
  website: 'Website', roles: 'Roles', auth: 'Account', 'me/photo': 'Own photo', 'me/password': 'Own password', 'me/contact': 'Own contact details',
  'me/staff-details': 'Own details', 'me/appearance': 'Own look', 'me/homework': 'Own homework', 'me/requests': 'Own requests', 'me/todos': 'Own to-do list',
}
const words = (s) => String(s ?? '').replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim()
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export const moduleLabel = (m) => MODULES[m] ?? cap(words(m)) ?? '—'

const VERB = { POST: 'Added / did', PUT: 'Saved', PATCH: 'Changed', DELETE: 'Deleted' }
export const KINDS = [['', 'Everything'], ['signin', 'Sign-ins'], ['add', 'Added / did'], ['change', 'Changed'], ['delete', 'Deleted']]

// "Changed · Fee challans · payments / void"
export function actionLabel(r) {
  if (r.module === 'sign-in') return r.ok ? 'Signed in' : 'Sign-in refused'
  const parts = String(r.route ?? r.path ?? '').split('/').filter((p) => p && p !== ':id')
  const at = parts.indexOf(r.module.includes('/') ? r.module.split('/')[1] : r.module)
  const rest = at >= 0 ? parts.slice(at + 1) : []
  return [VERB[r.method] ?? r.method, moduleLabel(r.module), rest.length ? words(rest.join(' / ')) : null].filter(Boolean).join(' · ')
}

export const OPS = {
  create: 'Added', update: 'Changed', delete: 'Deleted', 'soft-delete': 'Deleted (kept in Recently deleted)', upsert: 'Saved',
  'bulk-create': 'Added', 'bulk-update': 'Changed (several)', 'bulk-delete': 'Deleted (several)', 'bulk-soft-delete': 'Deleted (several, kept)',
}
export const tableLabel = (t) => cap(words(t))
export const fieldLabel = (f) => cap(words(f))
export const showValue = (v) => (v === null || v === undefined || v === '' ? '—' : String(v))

export const fmtWhen = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
export const dayIso = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}
