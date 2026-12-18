// The {fields} a design can use. The server fills them per person (modules/cards/utils/cardData.js);
// the issue adds title / dates / card number. `sample` is shown in the designer before a real
// person is picked.

// kinds: the template kinds a group is offered for (missing = every kind). Printout kinds have
// their own details (exam, result, fees, entry test); issued kinds have "This card".
const ISSUED = ['id_card', 'certificate', 'other']
const STUDENT_PRINTOUTS = ['admit_card', 'result_card', 'fee_card']

export const FIELD_GROUPS = [
  {
    label: 'Person',
    audience: 'any',
    fields: [
      { key: 'name', label: 'Name', sample: 'Mr. MUHAMMAD AHMAD' },
      { key: 'father_name', label: "Father's name", sample: 'Mr. ABDUL RAHMAN' },
      { key: 'dob', label: 'Date of birth', sample: '15/01/2014' },
      { key: 'dob_long', label: 'Date of birth (in words)', sample: '15 January 2014' },
      { key: 'gender', label: 'Gender', sample: 'Male' },
      { key: 'address', label: 'Address', sample: 'Matta Road, Khwaza Khela, Swat' },
      { key: 'phone', label: 'Phone', sample: '0348-9021577' },
    ],
  },
  {
    label: 'Student',
    audience: 'student',
    kinds: [...ISSUED, ...STUDENT_PRINTOUTS],
    fields: [
      { key: 'class', label: 'Class and section', sample: '5th EAGLE' },
      { key: 'class_name', label: 'Class', sample: '5th' },
      { key: 'section', label: 'Section', sample: 'EAGLE' },
      { key: 'roll_no', label: 'Roll / class no', sample: '12' },
      { key: 'gr_no', label: 'GR No', sample: '1756' },
      { key: 'blood_group', label: 'Blood group', sample: 'B+' },
      { key: 'b_form', label: 'B-Form No', sample: '15602-1234567-1' },
      { key: 'admission_date', label: 'Admission date', sample: '01/04/2022' },
      { key: 'religion', label: 'Religion', sample: 'ISLAM' },
    ],
  },
  {
    label: 'Staff',
    audience: 'staff',
    kinds: ISSUED,
    fields: [
      { key: 'role', label: 'Role (Teacher, Principal …)', sample: 'Teacher' },
      { key: 'cnic', label: 'CNIC', sample: '15602-0374688-9' },
      { key: 'employee_no', label: 'Employee No', sample: 'KPS-014' },
      { key: 'joining_date', label: 'Joining date', sample: '01/05/2015' },
    ],
  },
  {
    label: 'Exam',
    audience: 'any',
    kinds: ['admit_card', 'result_card'],
    fields: [
      { key: 'exam_name', label: 'Exam', sample: 'Annual Examination 2026' },
      { key: 'exam_roll_no', label: 'Exam roll no', sample: '501' },
      { key: 'exam_from', label: 'First paper date', sample: '01/03/2027' },
      { key: 'exam_to', label: 'Last paper date', sample: '10/03/2027' },
      { key: 'exam_rules', label: 'Rules & regulations', sample: '1. Bring this admit card to every paper.\n2. Reach the hall 15 minutes before the paper.\n3. Mobile phones are not allowed.' },
    ],
  },
  {
    label: 'Result',
    audience: 'any',
    kinds: ['result_card'],
    fields: [
      { key: 'total_marks', label: 'Total marks', sample: '700' },
      { key: 'obtained', label: 'Marks obtained', sample: '612' },
      { key: 'percentage', label: 'Percentage', sample: '87.43%' },
      { key: 'grade', label: 'Grade', sample: 'A1' },
      { key: 'grade_remark', label: 'Grade remark', sample: 'Outstanding' },
      { key: 'result', label: 'Result (PASS / FAIL)', sample: 'PASS' },
      { key: 'pass_marks', label: 'Pass marks (as set for the exam)', sample: '33' },
      { key: 'pass_percent', label: 'Pass percentage', sample: '33%' },
      { key: 'section_position', label: 'Position in section', sample: '2nd' },
      { key: 'class_position', label: 'Position in class', sample: '3rd' },
      { key: 'section_size', label: 'Students in section', sample: '32' },
      { key: 'class_size', label: 'Students in class', sample: '96' },
      { key: 'remarks', label: "Form master's remarks", sample: 'Hard working and well behaved.' },
      { key: 'grade_scale', label: 'Grade scale', sample: 'A1 80%+ · A 70%+ · B 60%+ · C 50%+ · D 40%+ · E 33%+' },
    ],
  },
  {
    label: 'Fees',
    audience: 'any',
    kinds: ['fee_card'],
    fields: [
      { key: 'fee_charged', label: 'Fee charged (session)', sample: '30,000' },
      { key: 'fee_concessions', label: 'Concessions', sample: '2,000' },
      { key: 'fee_fines', label: 'Fines', sample: '200' },
      { key: 'fee_paid', label: 'Paid', sample: '25,500' },
      { key: 'fee_balance', label: 'Owed now', sample: '2,700' },
    ],
  },
  {
    label: 'Applicant',
    audience: 'any',
    kinds: ['roll_slip'],
    fields: [
      { key: 'form_no', label: 'Form No', sample: '0042' },
      { key: 'test_roll_no', label: 'Test roll no', sample: '017' },
      { key: 'class_applied', label: 'Class applied for', sample: '6th' },
      { key: 'previous_school', label: 'Previous school', sample: 'Govt. Primary School' },
    ],
  },
  {
    label: 'Entry test',
    audience: 'any',
    kinds: ['roll_slip'],
    fields: [
      { key: 'test_name', label: 'Test', sample: 'Admission Test 2027' },
      { key: 'test_date', label: 'Test date', sample: '15/02/2027' },
      { key: 'test_date_long', label: 'Test date (in words)', sample: '15 February 2027' },
      { key: 'test_time', label: 'Test time', sample: '9:00 AM' },
      { key: 'venue', label: 'Venue', sample: 'Main hall, Male Campus' },
      { key: 'instructions', label: 'Instructions', sample: 'Bring this slip, two pencils and a clipboard.' },
    ],
  },
  {
    label: 'This card',
    audience: 'any',
    kinds: ISSUED,
    fields: [
      { key: 'title', label: 'Title of the issue', sample: 'Student Card 2026' },
      { key: 'extra', label: "The person's own line", sample: 'First position in class 5th' },
      { key: 'issue_date', label: 'Issue date', sample: '06/12/2026' },
      { key: 'issue_date_long', label: 'Issue date (in words)', sample: '6 December 2026' },
      { key: 'valid_until', label: 'Valid until', sample: '31/03/2027' },
      { key: 'code', label: 'Card number', sample: 'K7Q2M9XH4P' },
    ],
  },
  {
    label: 'School',
    audience: 'any',
    fields: [
      { key: 'school_name', label: 'School name', sample: 'Khyber Public School And College' },
      { key: 'school_short', label: 'Short name', sample: 'KPS' },
      { key: 'campus_name', label: 'Campus', sample: 'Male Campus' },
      { key: 'campus_address', label: 'Campus address', sample: 'Matta Road, Khwaza Khela, Swat' },
      { key: 'campus_phone', label: 'Campus phone', sample: '0348-9021577' },
      { key: 'session', label: 'Session', sample: '2026' },
    ],
  },
]

export const fieldsFor = (audience, kind) => FIELD_GROUPS.filter((g) => (
  (!g.kinds || !kind || g.kinds.includes(kind))
  && (g.audience === 'any' || audience === 'any' || g.audience === audience)
))

// ── tables (printouts): the lists a table element can show ──
// Each source: its columns (key → label) and made-up rows for the designer. The printing page puts
// the real rows in data._rows[source] (and the total row in data._totals[source]).
export const TABLE_SOURCES = {
  papers: {
    label: 'Date sheet papers',
    columns: { date: 'Date', day: 'Day', subject: 'Subject', time: 'Time', start: 'Starts', end: 'Ends', total_marks: 'Total marks', pass_marks: 'Pass marks' },
    sample: [
      ['01/03/2027', 'Monday', 'English', '9:00 – 12:00'], ['02/03/2027', 'Tuesday', 'Mathematics', '9:00 – 12:00'],
      ['03/03/2027', 'Wednesday', 'Urdu', '9:00 – 11:30'], ['04/03/2027', 'Thursday', 'General Science', '9:00 – 11:30'],
      ['06/03/2027', 'Saturday', 'Islamiyat', '9:00 – 11:00'], ['08/03/2027', 'Monday', 'Pakistan Studies', '9:00 – 11:00'],
      ['10/03/2027', 'Wednesday', 'Computer', '9:00 – 10:30'],
    ].map(([date, day, subject, time]) => ({ date, day, subject, time, start: time.split(' – ')[0], end: time.split(' – ')[1], total_marks: '100', pass_marks: '33' })),
  },
  marks: {
    label: 'Subject marks',
    columns: { subject: 'Subject', total_marks: 'Total marks', pass_marks: 'Pass marks', obtained: 'Obtained', grade: 'Grade', status: 'Status' },
    sample: [['English', 86], ['Mathematics', 95], ['Urdu', 81], ['General Science', 90], ['Islamiyat', 88], ['Pakistan Studies', 84], ['Computer', 88]]
      .map(([subject, m]) => ({ subject, total_marks: '100', pass_marks: '33', obtained: String(m), grade: m >= 80 ? 'A1' : 'A', status: 'Pass' })),
    total: { subject: 'Total', total_marks: '700', obtained: '612', grade: 'A1', status: 'Pass' },
  },
  months: {
    label: 'Fee months',
    columns: {
      month: 'Month', fee: 'Fee', concession: 'Concession', arrears: 'Arrears', fine: 'Fine', total: 'Total',
      paid: 'Paid', balance: 'Balance', paid_on: 'Paid on', receipt_no: 'Receipt No', status: 'Status',
    },
    sample: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => {
      const paid = i < 9
      return {
        month: `${m} 2026`, fee: '2,500', concession: i % 4 === 1 ? '500' : '', arrears: '', fine: i === 4 ? '200' : '',
        total: i % 4 === 1 ? '2,000' : i === 4 ? '2,700' : '2,500', paid: paid ? (i % 4 === 1 ? '2,000' : i === 4 ? '2,700' : '2,500') : '',
        balance: paid ? '0' : i < 11 ? '2,500' : '', paid_on: paid ? `${String(8 + (i % 3)).padStart(2, '0')}/${String(i + 1).padStart(2, '0')}/2026` : '',
        receipt_no: paid ? `RC-${String(120 + i).padStart(6, '0')}` : '', status: paid ? 'Paid' : i < 11 ? 'Unpaid' : '',
      }
    }),
    total: { fee: '30,000', concession: '1,500', fine: '200', paid: '22,700', balance: '5,000' },
  },
  // a list of chosen details, one per row: "Percentage | 87.43%", "Grade | A1" … (any design)
  details: {
    label: 'Details (one row per item you choose)',
    columns: { label: 'Item', value: 'Value' },
    sample: [],
  },
  subjects: {
    label: 'Entry test subjects',
    columns: { subject: 'Subject', total_marks: 'Total marks', pass_marks: 'Pass marks' },
    sample: [['English', 30], ['Mathematics', 40], ['Urdu', 30]].map(([subject, t]) => ({ subject, total_marks: String(t), pass_marks: String(Math.ceil(t * 0.4)) })),
    total: { subject: 'Total', total_marks: '100', pass_marks: '' },
  },
}
// the list each printout kind fills
export const SOURCE_OF_KIND = { admit_card: 'papers', result_card: 'marks', fee_card: 'months', roll_slip: 'subjects' }
// a new table's columns (the designer's "Table" button)
export const DEFAULT_COLUMNS = {
  papers: [['date', 18], ['day', 16], ['subject', 40], ['time', 26]],
  marks: [['subject', 40], ['total_marks', 15], ['obtained', 16], ['grade', 12], ['status', 15]],
  details: [['label', 45], ['value', 55]],
  months: [['month', 14], ['fee', 11], ['concession', 11], ['fine', 8], ['total', 11], ['paid', 11], ['paid_on', 12], ['receipt_no', 12], ['balance', 10]],
  subjects: [['subject', 60], ['total_marks', 40]],
}
// the first rows of a new Details table, per design kind (all can be changed in the table settings)
const DETAILS_ROWS = {
  result_card: [['percentage', 'Percentage'], ['grade', 'Grade'], ['result', 'Result'], ['section_position', 'Position in section'], ['class_position', 'Position in class']],
  fee_card: [['fee_charged', 'Charged'], ['fee_paid', 'Paid'], ['fee_balance', 'Owed now']],
  admit_card: [['exam_name', 'Exam'], ['exam_roll_no', 'Roll No.'], ['class', 'Class']],
}
export const detailsRowsFor = (kind) => (DETAILS_ROWS[kind] ?? [['name', 'Name'], ['father_name', "Father's name"], ['class', 'Class']])
  .map(([key, label]) => ({ key, label }))
// every field, for choosing a Details row: [{ key, label, group }]
export const ALL_FIELDS = FIELD_GROUPS.flatMap((g) => g.fields.map((f) => ({ key: f.key, label: f.label, group: g.label })))

export const columnsFor = (source) => (DEFAULT_COLUMNS[source] ?? []).map(([key, width]) => ({
  key, label: TABLE_SOURCES[source].columns[key], width, align: ['subject', 'month', 'day'].includes(key) ? 'left' : 'center',
}))

const SAMPLE_ROWS = {
  _rows: Object.fromEntries(Object.entries(TABLE_SOURCES).map(([k, v]) => [k, v.sample])),
  _totals: Object.fromEntries(Object.entries(TABLE_SOURCES).filter(([, v]) => v.total).map(([k, v]) => [k, v.total])),
}

export const SAMPLE = { ...Object.fromEntries(FIELD_GROUPS.flatMap((g) => g.fields.map((f) => [f.key, f.sample]))), ...SAMPLE_ROWS }

// today on this computer, YYYY-MM-DD
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const dmy = (iso) => {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}
export const longDay = (iso) => {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

// What a card is filled with: the person's saved details + the issue's title / dates + its number.
export const cardData = (issue, item) => ({
  ...(item?.data ?? {}),
  title: issue?.title ?? '',
  extra: item?.extraText ?? '',
  issue_date: dmy(issue?.issueDate),
  issue_date_long: longDay(issue?.issueDate),
  valid_until: dmy(issue?.validUntil),
  code: item?.code ?? '',
})

// "{name} of class {class}" -> filled text. Unknown fields are left as they are; empty ones vanish.
// A text whose details are ALL empty is left out entirely ("Valid until {valid_until}" with no date).
// {field} = the detail; {field|text} = the detail, or the text when the detail is empty (e.g. the
// template's default remarks). A text whose details are ALL empty (and have no default) is left out.
const FIELD_RE = /\{([a-z_]+)(?:\|([^}]*))?\}/g
export const fillText = (text, data) => {
  const src = String(text ?? '')
  const has = (k) => Object.prototype.hasOwnProperty.call(data ?? {}, k)
  const used = [...src.matchAll(FIELD_RE)].filter((m) => has(m[1]))
  if (used.length && used.every((m) => String(data[m[1]] ?? '').trim() === '' && !(m[2] ?? '').trim())) return ''
  return src.replace(FIELD_RE, (all, key, fallback) => {
    if (!has(key)) return all
    const v = String(data[key] ?? '')
    return v.trim() === '' && fallback !== undefined ? fallback : v
  })
}
// the default written after "|" in {key|…} (null when there is none)
export const fieldDefault = (content, key) => {
  const m = new RegExp(`\\{${key}(?:\\|([^}]*))?\\}`).exec(String(content ?? ''))
  return m ? (m[1] ?? '') : null
}
export const setFieldDefault = (content, key, value) => String(content ?? '').replace(
  new RegExp(`\\{${key}(?:\\|[^}]*)?\\}`), `{${key}${value ? `|${value.replace(/[{}]/g, '')}` : ''}}`,
)

// the page that confirms a card (QR code)
export const verifyUrl = (code) => `${window.location.origin}/verify/${code}`
