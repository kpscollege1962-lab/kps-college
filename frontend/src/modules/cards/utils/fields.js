// The {fields} a design can use. The server fills them per person (modules/cards/utils/cardData.js);
// the issue adds title / dates / card number. `sample` is shown in the designer before a real
// person is picked.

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
    fields: [
      { key: 'role', label: 'Role (Teacher, Principal …)', sample: 'Teacher' },
      { key: 'cnic', label: 'CNIC', sample: '15602-0374688-9' },
      { key: 'employee_no', label: 'Employee No', sample: 'KPS-014' },
      { key: 'joining_date', label: 'Joining date', sample: '01/05/2015' },
    ],
  },
  {
    label: 'This card',
    audience: 'any',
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

export const fieldsFor = (audience) => FIELD_GROUPS.filter((g) => g.audience === 'any' || audience === 'any' || g.audience === audience)

export const SAMPLE = Object.fromEntries(FIELD_GROUPS.flatMap((g) => g.fields.map((f) => [f.key, f.sample])))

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
export const fillText = (text, data) => {
  const src = String(text ?? '')
  const keys = [...src.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]).filter((k) => Object.prototype.hasOwnProperty.call(data ?? {}, k))
  if (keys.length && keys.every((k) => String(data[k] ?? '').trim() === '')) return ''
  return src.replace(/\{([a-z_]+)\}/g, (all, key) => (
    Object.prototype.hasOwnProperty.call(data ?? {}, key) ? String(data[key] ?? '') : all
  ))
}

// the page that confirms a card (QR code)
export const verifyUrl = (code) => `${window.location.origin}/verify/${code}`
