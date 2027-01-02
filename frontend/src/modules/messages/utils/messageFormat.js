import { format } from 'date-fns'

export const fmtWhen = (v) => (v ? format(new Date(v), 'd MMM yyyy, h:mm a') : '')

export const STATUS = {
  waiting: ['Waiting', 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'],
  sending: ['Sending', 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'],
  sent: ['Sent', 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'],
  failed: ['Not sent', 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'],
  skipped: ['Left out', 'bg-muted text-muted-foreground'],
}
export const CHANNEL = { whatsapp: 'WhatsApp', email: 'Email' }

// details of a wording, as the office reads them on the buttons
export const FIELD_LABEL = {
  student: 'Student', class: 'Class', father: 'Father', date: 'Date', reason: 'Reason', month: 'Month', amount: 'Amount',
  due_date: 'Last date', challan_no: 'Challan no', months: 'Months', days_late: 'Days late', receipt_no: 'Receipt no', balance: 'Still to pay',
  exam: 'Exam', start_date: 'First paper', papers: 'Papers (list)', roll_no: 'Roll no', subject: 'Subject', old_date: 'Old date', new_date: 'New date',
  marks: 'Marks', total: 'Total marks', percent: '%', grade: 'Grade', result: 'Result', position: 'Position', remarks: 'Remarks',
  title: 'Title', message: 'Message', request: 'Request', answer: 'Answer', reply: 'Reply', test: 'Entry test', time: 'Time', venue: 'Place',
  name: 'Name', book: 'Book', periods: 'Periods (list)', username: 'User name', role: 'Role', link: 'Address of the software',
  school: 'School', campus: 'Campus',
}

const SAMPLE = {
  student: 'Mr. Ahmad Khan', class: '5ᵗʰ EAGLE', father: 'Mr. Karim Khan', date: '12/01/2027', reason: '', month: 'Jan 2027', amount: '4,500',
  due_date: '10/01/2027', challan_no: 'CH-000123', months: 'Dec 2026, Jan 2027', days_late: '5', receipt_no: 'RC-000045', balance: '0',
  exam: 'Annual Examination', start_date: 'Monday, 1 March 2027', papers: 'Mon 1 Mar: English, 9:30 AM\nTue 2 Mar: Mathematics, 9:30 AM', roll_no: '105',
  subject: 'English', old_date: 'Monday, 1 March 2027', new_date: 'Friday, 5 March 2027, 9:30 AM', marks: '412', total: '500', percent: '82.4', grade: 'A',
  result: 'Passed', position: '3', remarks: 'Excellent', title: 'Annual day', message: 'The annual day is on 20 January at 10 AM.',
  request: 'Leave (12/01/2027 to 13/01/2027)', answer: 'Approved', reply: '', test: 'Entry test 2027', time: '9:00 AM', venue: 'Main hall',
  name: 'Mr. Karim Khan', book: 'Physics Part 1', periods: 'Period 3: 5ᵗʰ EAGLE, English (for Mr. Ali)', username: 'karim.khan', role: 'teacher', link: 'https://…',
}

// the same rule as the server: a line whose details are ALL empty is left out
export const fillText = (template, extra = {}) => {
  const data = { ...SAMPLE, ...extra }
  return String(template ?? '').split('\n').flatMap((line) => {
    const used = [...line.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1])
    if (used.length && used.every((k) => !data[k])) return []
    return [line.replace(/\{([a-z_]+)\}/g, (all, k) => (k in data ? data[k] : all))]
  }).join('\n').trim()
}
