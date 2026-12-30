// Ready-made designs in the school's colours. "Use this" copies one into a new template that can be
// changed freely; the ready-made ones themselves never change.
import { KPS, uid } from './design'
import { TABLE_SOURCES } from './fields'

const GRAD = `linear-gradient(135deg, ${KPS.deep} 0%, ${KPS.indigo} 60%, ${KPS.sky} 100%)`
const GRAD_V = `linear-gradient(170deg, ${KPS.deep} 0%, ${KPS.indigo} 65%, ${KPS.sky} 100%)`
const GOLD = KPS.gold

const el = (type, x, y, w, h, over = {}) => ({
  id: uid(), type, x, y, w, h, rotate: 0, opacity: 1, hidden: false, locked: false, fill: '', stroke: '', strokeWidth: 0, radius: 0, ...over,
})
const T = (content, x, y, w, h, text = {}, over = {}) => el('text', x, y, w, h, {
  ...over,
  text: { content, font: 'sans', size: 10, weight: 400, italic: false, underline: false, color: '#111827', align: 'left', valign: 'middle', upper: false, spacing: 0, lineHeight: 1.2, fit: false, ...text },
})
const R = (x, y, w, h, fill, over = {}) => el('shape', x, y, w, h, { shape: 'rect', fill, ...over })
const O = (x, y, w, h, fill, over = {}) => el('shape', x, y, w, h, { shape: 'ellipse', fill, ...over })
const L = (x, y, w, fill = '#334155', thick = 0.25) => el('shape', x, y, w, thick, { shape: 'line', fill })
const IMG = (src, x, y, w, h, over = {}) => el('image', x, y, w, h, { src, fit: 'contain', ...over })
const PHOTO = (x, y, w, h, over = {}) => el('photo', x, y, w, h, { fit: 'cover', ...over })
const QR = (x, y, s, over = {}) => el('qr', x, y, s, s, { fill: '#ffffff', color: '#000000', ...over })
// a list (printouts): cols = [[key, width, heading?]]; 'blank' = an empty column (signatures)
const TABLE = (source, x, y, w, h, cols, table = {}) => el('table', x, y, w, h, {
  table: {
    source,
    columns: cols.map(([key, width, label]) => ({
      key, width, label: label ?? TABLE_SOURCES[source].columns[key] ?? '', align: ['subject', 'month', 'day', 'exam'].includes(key) ? 'left' : 'center',
    })),
    font: 'sans', size: 9, color: '#111827', headFill: '#e8eaf6', headColor: KPS.ink, border: '#334155', borderWidth: 0.2,
    stripe: '', rowHeight: 0, total: false, totalLabel: 'Total', ...table,
  },
})
const side = (color, elements, bg = {}) => ({
  background: { color, image: '', imageFit: 'cover', imageOpacity: 1, imageSize: 60, imageX: 50, imageY: 50, imageLayer: 'back', ...bg }, elements,
})
// a Details table: one row per field ([key, label]), no heading row
const DETAILS = (x, y, w, h, list, table = {}) => el('table', x, y, w, h, {
  table: {
    source: 'details',
    columns: [{ key: 'label', label: '', width: 45, align: 'left' }, { key: 'value', label: '', width: 55, align: 'left' }],
    rows: list.map(([key, label]) => ({ key, label })),
    font: 'sans', size: 10, color: '#111827', headFill: '', headColor: KPS.ink, border: '#334155', borderWidth: 0.2,
    stripe: '', rowHeight: 0, total: false, totalLabel: 'Total', ...table,
  },
})

// label / value rows (ID cards, leaving certificate)
const rows = (list, { x, y, step, lw, vw, size, labelColor = '#64748b', valueColor = KPS.ink, h, font = 'sans', valueWeight = 600, rule }) => list.flatMap(([label, value], i) => {
  const yy = y + i * step
  const out = [
    T(label, x, yy, lw, h, { size, color: labelColor, weight: 500 }),
    T(value, x + lw, yy, vw, h, { size, color: valueColor, weight: valueWeight, font, fit: true }),
  ]
  if (rule) out.push(L(x + lw, yy + h, vw, rule, 0.2))
  return out
})

const crestBadge = (x, y, s) => [
  R(x, y, s, s, '#ffffff', { radius: s * 0.18 }),
  IMG('/kps-logo.png', x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88),
]

// ── Student ID card (standing, front + back) ─────────────────────────────────
const studentCard = () => ({
  size: { w: 54, h: 85.6 },
  sides: [
    side('#ffffff', [
      R(0, 0, 54, 26, GRAD),
      O(33, -12, 32, 32, 'rgba(255,255,255,0.08)'),
      O(-10, 14, 22, 22, 'rgba(255,255,255,0.06)'),
      ...crestBadge(3, 3, 11),
      T('{school_name}', 15.5, 2.6, 36, 7.4, { size: 6.4, weight: 800, color: '#ffffff', upper: true, lineHeight: 1.05, fit: true }),
      T('{campus_name}', 15.5, 10, 36, 3.6, { size: 5.2, color: '#bae6fd', weight: 600 }),
      PHOTO(15.35, 15.5, 23.3, 30, { stroke: '#ffffff', strokeWidth: 0.9, radius: 2 }),
      T('STUDENT CARD', 2, 18, 11, 3.6, { size: 3.6, weight: 800, color: '#ffffff', spacing: 6 }),
      T('{name}', 2.5, 46.5, 49, 6.2, { size: 9, weight: 800, color: KPS.ink, align: 'center', fit: true }),
      T('Class {class}', 2.5, 52.6, 49, 4, { size: 7, weight: 700, color: KPS.indigo, align: 'center' }),
      ...rows([['GR No.', '{gr_no}'], ["Father", '{father_name}'], ['Date of birth', '{dob}'], ['Blood group', '{blood_group}'], ['Phone', '{phone}']],
        { x: 4, y: 57.6, step: 3.9, lw: 16, vw: 31, size: 5.6, h: 3.6 }),
      R(0, 78.4, 54, 7.2, GRAD),
      T('Session {session}', 3, 79.2, 24, 5.6, { size: 5.4, weight: 700, color: '#ffffff' }),
      T('Valid until {valid_until}', 24, 79.2, 27, 5.6, { size: 5, color: '#e0f2fe', align: 'right' }),
    ]),
    side('#ffffff', [
      R(0, 0, 54, 3, GRAD),
      T('If found, please return to', 4, 6, 46, 4, { size: 5.8, color: '#64748b', align: 'center' }),
      T('{school_name}', 4, 10, 46, 8, { size: 7.6, weight: 800, color: KPS.ink, align: 'center', upper: true, fit: true, lineHeight: 1.1 }),
      T('{campus_address}', 4, 18.2, 46, 6.4, { size: 5.6, color: '#334155', align: 'center', fit: true }),
      T('Phone: {campus_phone}', 4, 24.6, 46, 3.8, { size: 5.4, color: '#334155', align: 'center', fit: true }),
      QR(17, 30, 20),
      T('Scan to check this card · No. {code}', 3, 50.6, 48, 3.4, { size: 4.6, color: '#64748b', align: 'center' }),
      T('• Carry this card at all times in the school.\n• It cannot be given to anyone else.\n• Report a lost card to the school office.', 5, 55, 44, 13, { size: 5, color: '#334155', lineHeight: 1.45, valign: 'top' }),
      L(29, 75, 21),
      T('Principal', 29, 75.6, 21, 3.4, { size: 5, color: '#334155', align: 'center' }),
      R(0, 82.6, 54, 3, GRAD),
    ]),
  ],
})

// ── Staff ID card (lying, front + back) ──────────────────────────────────────
const staffCard = () => ({
  size: { w: 85.6, h: 54 },
  sides: [
    side('#ffffff', [
      R(0, 0, 28, 54, GRAD_V),
      O(-12, 34, 30, 30, 'rgba(255,255,255,0.07)'),
      ...crestBadge(9, 3, 10),
      PHOTO(4.3, 15.5, 19.4, 25, { stroke: '#ffffff', strokeWidth: 0.7, radius: 1.5 }),
      T('{role}', 3, 43.5, 22, 4.6, { size: 5.8, weight: 800, color: '#ffffff', align: 'center', upper: true, fit: true }, { fill: KPS.sky, radius: 2.3 }),
      T('{school_name}', 31, 2.6, 52, 6, { size: 7.2, weight: 800, color: KPS.deep, upper: true, fit: true, font: 'display' }),
      T('{campus_name} · STAFF CARD', 31, 8.6, 52, 3.6, { size: 5.2, weight: 700, color: '#0284c7', spacing: 8 }),
      L(31, 13.2, 52, '#e2e8f0', 0.3),
      T('{name}', 31, 14.6, 52, 6, { size: 9.4, weight: 800, color: KPS.ink, fit: true }),
      ...rows([['CNIC', '{cnic}'], ['Employee No', '{employee_no}'], ['Joined', '{joining_date}'], ['Phone', '{phone}']],
        { x: 31, y: 21.8, step: 4, lw: 16, vw: 22, size: 5.8, h: 3.7 }),
      QR(70.5, 31.5, 13),
      T('Valid until {valid_until}', 31, 39.4, 38, 3.8, { size: 5.2, color: '#64748b' }),
      T('Card No. {code}', 31, 43.2, 38, 3.4, { size: 4.8, color: '#94a3b8', font: 'mono' }),
      R(28, 51.6, 57.6, 2.4, KPS.sky),
    ]),
    side('#ffffff', [
      R(0, 0, 85.6, 4, GRAD),
      IMG('/kps-logo.png', 6, 9, 15, 15),
      T('This card is the property of', 24, 8.5, 56, 4, { size: 5.8, color: '#64748b' }),
      T('{school_name}', 24, 12.5, 56, 6, { size: 7.6, weight: 800, color: KPS.ink, upper: true, fit: true }),
      T('{campus_name}', 24, 18.5, 56, 4, { size: 6, color: KPS.indigo, weight: 600 }),
      T('If found, please return it to the school office:\n{campus_address} · {campus_phone}', 6, 27, 73.6, 10, { size: 5.6, color: '#334155', align: 'center', lineHeight: 1.4, fit: true }),
      L(54, 43.5, 25),
      T('Principal', 54, 44.2, 25, 3.6, { size: 5.4, color: '#334155', align: 'center' }),
      T('Issued {issue_date}', 6, 44.2, 30, 3.6, { size: 5.2, color: '#64748b' }),
      R(0, 50, 85.6, 4, GRAD),
    ]),
  ],
})

// ── A4 standing frame used by the two letters ────────────────────────────────
const letterFrame = (title) => [
  R(7, 7, 196, 283, 'transparent', { stroke: KPS.deep, strokeWidth: 1.6 }),
  R(10, 10, 190, 277, 'transparent', { stroke: GOLD, strokeWidth: 0.5 }),
  IMG('{watermark}', 45, 95, 120, 120, { opacity: 0.07 }),
  IMG('{letterhead}', 16, 15, 178, 36),
  T(title, 15, 60, 180, 13, { size: 22, weight: 700, color: KPS.deep, align: 'center', upper: true, spacing: 8, font: 'display' }),
  L(80, 75, 50, GOLD, 0.5),
  T('Certificate No. {code}', 22, 82, 80, 6, { size: 9, color: '#475569', font: 'mono' }),
  T('Date: {issue_date}', 108, 82, 80, 6, { size: 9.5, color: '#475569', align: 'right' }),
  T('{campus_address} · {campus_phone}', 15, 274, 180, 6, { size: 8, color: '#64748b', align: 'center', fit: true }),
]

const characterCertificate = () => ({
  size: { w: 210, h: 297 },
  sides: [side(KPS.paper, [
    ...letterFrame('Character Certificate'),
    T('This is to certify that {name}, son / daughter of {father_name}, GR No. {gr_no}, has been a bonafide student of this institution and studied in class {class} during the session {session}. According to the school record, the date of birth is {dob_long}.\n\nTo the best of my knowledge, the student bears a good moral character and has not taken part in any activity against the school or the State. I wish the student every success in life.',
      22, 98, 166, 100, { size: 13, color: '#1f2937', align: 'justify', lineHeight: 1.9, font: 'serif', valign: 'top' }),
    O(92, 222, 26, 26, 'transparent', { stroke: GOLD, strokeWidth: 0.5 }),
    T('Seal', 92, 231, 26, 8, { size: 9, color: '#a8a29e', align: 'center' }),
    L(24, 245, 58),
    T('Class Teacher', 24, 246.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    IMG('{sign_principal}', 135, 231, 44, 13.5),
    IMG('{stamp}', 123, 225, 22, 22, { opacity: 0.9, rotate: -8 }),
    L(128, 245, 58),
    T('Principal', 128, 246.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    QR(178, 252, 16),
  ])],
})

const leavingCertificate = () => ({
  size: { w: 210, h: 297 },
  sides: [side(KPS.paper, [
    ...letterFrame('School Leaving Certificate'),
    ...rows([
      ['Name of student', '{name}'],
      ["Father's name", '{father_name}'],
      ['GR No.', '{gr_no}'],
      ['Date of birth', '{dob}  ({dob_long})'],
      ['Date of admission', '{admission_date}'],
      ['Class at leaving', '{class}'],
      ['Date of leaving', '{leaving_date}'],
      ['Reason for leaving', '{extra}'],
      ['Conduct', 'Good'],
    ], { x: 24, y: 98, step: 11.5, lw: 54, vw: 108, size: 11.5, h: 8, labelColor: '#374151', font: 'serif', valueWeight: 700, rule: '#cbd5e1' }),
    T('Certified that the above details are correct according to the school record, and that no dues are outstanding against the student.',
      24, 206, 162, 18, { size: 11.5, color: '#1f2937', font: 'serif', lineHeight: 1.6, align: 'justify', valign: 'top' }),
    L(24, 248, 58),
    T('Office / Clerk', 24, 249.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    IMG('{sign_principal}', 135, 234, 44, 13.5),
    IMG('{stamp}', 123, 228, 22, 22, { opacity: 0.9, rotate: -8 }),
    L(128, 248, 58),
    T('Principal', 128, 249.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    QR(178, 252, 16),
  ])],
})

// Bonafide / surety: the student is on the rolls now (for a visa, a bank, a scholarship…);
// the purpose is the person's own line ({extra}).
const bonafideCertificate = () => ({
  size: { w: 210, h: 297 },
  sides: [side(KPS.paper, [
    ...letterFrame('Bonafide Certificate'),
    T('This is to certify that {name}, son / daughter of {father_name}, GR No. {gr_no}, is a bonafide student of this institution, studying in class {class} during the session {session}. According to the school record, the date of birth is {dob_long}.\n\nThis certificate is issued on the request of the student / parent for the purpose of: {extra}.',
      22, 98, 166, 96, { size: 13, color: '#1f2937', align: 'justify', lineHeight: 1.9, font: 'serif', valign: 'top' }),
    T('Date of issue: {issue_date_long}', 22, 200, 120, 8, { size: 11, color: '#374151', font: 'serif' }),
    O(92, 222, 26, 26, 'transparent', { stroke: GOLD, strokeWidth: 0.5 }),
    T('Seal', 92, 231, 26, 8, { size: 9, color: '#a8a29e', align: 'center' }),
    L(24, 245, 58),
    T('Office / Clerk', 24, 246.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    IMG('{sign_principal}', 135, 231, 44, 13.5),
    IMG('{stamp}', 123, 225, 22, 22, { opacity: 0.9, rotate: -8 }),
    L(128, 245, 58),
    T('Principal', 128, 246.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    QR(178, 252, 16),
  ])],
})

// Birth certificate (school record): the date of birth as entered at admission.
const birthCertificate = () => ({
  size: { w: 210, h: 297 },
  sides: [side(KPS.paper, [
    ...letterFrame('Date of Birth Certificate'),
    ...rows([
      ['Name of student', '{name}'],
      ["Father's name", '{father_name}'],
      ['GR No.', '{gr_no}'],
      ['Date of birth (figures)', '{dob}'],
      ['Date of birth (words)', '{dob_long}'],
      ['Date of admission', '{admission_date}'],
      ['Present class', '{class}'],
    ], { x: 24, y: 98, step: 11.5, lw: 58, vw: 104, size: 11.5, h: 8, labelColor: '#374151', font: 'serif', valueWeight: 700, rule: '#cbd5e1' }),
    T('Certified that the above date of birth is correct according to the admission register of this institution.',
      24, 186, 162, 16, { size: 11.5, color: '#1f2937', font: 'serif', lineHeight: 1.6, align: 'justify', valign: 'top' }),
    T('Date of issue: {issue_date_long}', 24, 204, 120, 8, { size: 11, color: '#374151', font: 'serif' }),
    L(24, 248, 58),
    T('Office / Clerk', 24, 249.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    IMG('{sign_principal}', 135, 234, 44, 13.5),
    IMG('{stamp}', 123, 228, 22, 22, { opacity: 0.9, rotate: -8 }),
    L(128, 248, 58),
    T('Principal', 128, 249.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
    QR(178, 252, 16),
  ])],
})

// ── A4 lying: merit / position ───────────────────────────────────────────────
const corner = (x, y) => R(x, y, 7, 7, GOLD, { rotate: 45 })
const meritCertificate = () => ({
  size: { w: 297, h: 210 },
  sides: [side(KPS.paper, [
    R(6, 6, 285, 198, 'transparent', { stroke: KPS.deep, strokeWidth: 2.2 }),
    R(10.5, 10.5, 276, 189, 'transparent', { stroke: GOLD, strokeWidth: 0.7 }),
    corner(4.5, 4.5), corner(285.5, 4.5), corner(4.5, 198.5), corner(285.5, 198.5),
    IMG('{watermark}', 98.5, 45, 100, 100, { opacity: 0.06 }),
    R(24, 10.5, 15, 120, `linear-gradient(180deg, ${KPS.deep}, ${KPS.indigo} 70%, ${KPS.sky})`),
    R(258, 10.5, 15, 120, `linear-gradient(180deg, ${KPS.deep}, ${KPS.indigo} 70%, ${KPS.sky})`),
    IMG('/kps-logo.png', 138.5, 15, 20, 20),
    T('{school_name}', 45, 36, 207, 9, { size: 16, weight: 700, color: KPS.deep, align: 'center', upper: true, spacing: 4, font: 'display', fit: true }),
    T('{campus_name} · Session {session}', 45, 45, 207, 5.5, { size: 9.5, color: '#64748b', align: 'center', spacing: 6 }),
    T('Certificate of Merit', 45, 53, 207, 22, { size: 46, color: GOLD, align: 'center', font: 'script' }),
    T('This certificate is proudly presented to', 45, 79, 207, 7, { size: 13, color: '#57534e', align: 'center', font: 'serif', italic: true }),
    T('{name}', 45, 88, 207, 15, { size: 26, weight: 700, color: KPS.deep, align: 'center', font: 'display', fit: true }),
    L(88, 104, 121, GOLD, 0.5),
    T('Class {class}', 45, 107, 207, 6, { size: 10.5, weight: 600, color: KPS.indigo, align: 'center', spacing: 6, upper: true }),
    T('{extra}', 55, 115, 187, 18, { size: 14.5, color: '#1f2937', align: 'center', font: 'serif', lineHeight: 1.45 }),
    O(133.5, 150, 30, 30, `radial-gradient(circle at 35% 30%, #fde68a 0%, ${GOLD} 75%)`, { stroke: '#92400e', strokeWidth: 0.4 }),
    T('{school_short}', 133.5, 159.5, 30, 11, { size: 13, weight: 700, color: '#ffffff', align: 'center', font: 'display' }),
    L(45, 172, 68),
    T('Controller of Examinations', 45, 173.5, 68, 6, { size: 10, color: '#334155', align: 'center', weight: 600 }),
    IMG('{sign_principal}', 191, 158, 54, 13.5),
    IMG('{stamp}', 179, 152, 22, 22, { opacity: 0.9, rotate: -8 }),
    L(184, 172, 68),
    T('Principal', 184, 173.5, 68, 6, { size: 10, color: '#334155', align: 'center', weight: 600 }),
    T('Date: {issue_date}', 45, 186, 90, 5.5, { size: 8.5, color: '#64748b' }),
    T('Certificate No. {code}', 45, 191, 90, 5, { size: 7.5, color: '#94a3b8', font: 'mono' }),
    QR(262, 175, 17),
  ])],
})

// ── A4 lying: appreciation (students or staff) ───────────────────────────────
const appreciationCertificate = () => ({
  size: { w: 297, h: 210 },
  sides: [side('#ffffff', [
    O(-45, -65, 150, 150, GRAD),
    O(232, 146, 125, 125, `linear-gradient(135deg, ${KPS.sky}, ${KPS.indigo})`),
    O(-22, 168, 62, 62, 'rgba(14,165,233,0.14)'),
    O(250, -30, 70, 70, 'rgba(59,63,152,0.10)'),
    R(12, 12, 273, 186, 'transparent', { stroke: KPS.indigo, strokeWidth: 0.6 }),
    ...crestBadge(20, 18, 22),
    IMG('{watermark}', 103.5, 55, 90, 90, { opacity: 0.05 }),
    T('Certificate', 50, 30, 197, 16, { size: 34, weight: 700, color: KPS.deep, align: 'center', upper: true, spacing: 14, font: 'display' }),
    T('of appreciation', 50, 46, 197, 8, { size: 12, weight: 700, color: KPS.sky, align: 'center', upper: true, spacing: 30 }),
    T('This certificate is presented to', 50, 66, 197, 7, { size: 13, color: '#57534e', align: 'center', font: 'serif', italic: true }),
    T('{name}', 50, 75, 197, 15, { size: 26, weight: 700, color: KPS.ink, align: 'center', font: 'serif', fit: true }),
    L(98, 92, 101, KPS.sky, 0.6),
    T('{extra}', 55, 97, 187, 22, { size: 14, color: '#1f2937', align: 'center', font: 'serif', lineHeight: 1.5 }),
    T('{school_name} · {campus_name}', 50, 122, 197, 6, { size: 9.5, color: '#64748b', align: 'center', spacing: 4 }),
    L(50, 160, 66),
    T('Date: {issue_date}', 50, 161.5, 66, 6, { size: 10, color: '#334155', align: 'center' }),
    IMG('{sign_principal}', 188, 146, 52, 13.5),
    IMG('{stamp}', 176, 140, 22, 22, { opacity: 0.9, rotate: -8 }),
    L(181, 160, 66),
    T('Principal', 181, 161.5, 66, 6, { size: 10, color: '#334155', align: 'center', weight: 600 }),
    QR(22, 172, 15),
    T('No. {code}', 39, 182, 60, 5, { size: 7.5, color: '#94a3b8', font: 'mono' }),
  ])],
})

// ── Printouts (chosen in the Printouts tab; filled by the page that prints them) ──
const sign = (x, y, w, label, size = 7) => [L(x, y, w, '#334155', 0.25), T(label, x, y + 0.8, w, 4.5, { size, align: 'center', color: '#334155' })]
// the saved signature above a line (Digital signing, step 66: empty in Manual) and the school stamp
// beside the Principal's line
const signPic = (src, x, y, w, h = 10) => IMG(src, x + 3, y - h - 0.5, w - 6, h)
const stampPic = (x, y, s = 20) => IMG('{stamp}', x - s / 2, y - s + 2, s, s, { opacity: 0.9, rotate: -8 })

// Admit card: half A4 (two per page), passport photo (35 × 45 mm), the exam's papers in a table and
// the date sheet's rules & regulations beside it
const admitCard = () => ({
  size: { w: 210, h: 148 },
  sides: [side('#ffffff', [
    R(3, 3, 204, 142, '', { stroke: KPS.deep, strokeWidth: 0.8, radius: 3 }),
    R(4.6, 4.6, 200.8, 138.8, '', { stroke: KPS.deep, strokeWidth: 0.2, radius: 2 }),
    IMG('{letterhead}', 10, 7, 190, 20),
    R(50, 28.5, 110, 7, KPS.deep, { radius: 3.5 }),
    T('Admit card · {exam_name}', 50, 28.5, 110, 7, { size: 10, weight: 700, color: '#ffffff', align: 'center', upper: true, spacing: 6, fit: true }),
    ...rows([['Roll No.', '{exam_roll_no}'], ['Name', '{name}'], ["Father's name", '{father_name}']], { x: 10, y: 39, step: 7.5, lw: 24, vw: 48, size: 9, h: 6, rule: '#cbd5e1' }),
    ...rows([['Class', '{class}'], ['GR No.', '{gr_no}'], ['Date of birth', '{dob}']], { x: 86, y: 39, step: 7.5, lw: 22, vw: 42, size: 9, h: 6, rule: '#cbd5e1' }),
    ...rows([['Address', '{address}']], { x: 10, y: 61.5, step: 7.5, lw: 24, vw: 126, size: 9, h: 6, rule: '#cbd5e1' }),
    PHOTO(165, 37, 35, 45, { stroke: KPS.deep, strokeWidth: 0.4, radius: 1 }),
    TABLE('papers', 10, 85, 114, 40, [['date', 16], ['day', 14], ['subject', 36], ['time', 24], ['blank', 18, 'Invigilator']], { size: 8.5 }),
    R(127, 85, 73, 40, '', { stroke: KPS.deep, strokeWidth: 0.25, radius: 1 }),
    T('Rules & regulations', 129, 86, 69, 4.5, { size: 7.5, weight: 700, color: KPS.deep, upper: true, spacing: 2 }),
    T('{exam_rules}', 129, 91, 69, 33, { size: 7, valign: 'top', color: '#1f2937', lineHeight: 1.25, fit: true }),
    signPic('{sign_exam_controller}', 14, 134, 46, 8),
    ...sign(14, 134, 46, 'Controller of Examinations'),
    T('Bring this card to every paper.', 64, 134.5, 82, 4.5, { size: 7, color: '#64748b', italic: true, align: 'center' }),
    stampPic(146, 134, 15),
    signPic('{sign_principal}', 150, 134, 46, 8),
    ...sign(150, 134, 46, 'Principal'),
  ])],
})

// Result card (DMC): A4 standing, subject marks with the total, positions and remarks
// Result card / marks sheet (A4): the student's details, the subject table with Objective / Oral
// and Subjective marks and each subject's %, then every examination of the session with the
// overall result (positions, class strength, attendance), the date declared and the policy note.
const resultCard = () => ({
  size: { w: 210, h: 297 },
  sides: [side('#ffffff', [
    R(6, 6, 198, 285, '', { stroke: KPS.deep, strokeWidth: 0.8, radius: 2 }),
    IMG('{letterhead}', 12, 10, 186, 26),
    T('Detailed Marks Certificate', 12, 38, 186, 8, { size: 16, weight: 700, color: KPS.ink, align: 'center', font: 'display', spacing: 3 }),
    T('Session {session}', 12, 46.5, 186, 5, { size: 9.5, align: 'center', color: '#475569', weight: 600 }),
    ...rows([['Class', '{class}'], ['GR No.', '{gr_no}'], ['Roll No.', '{exam_roll_no}']], { x: 14, y: 56, step: 7.5, lw: 18, vw: 34, size: 9.5, h: 6, rule: '#cbd5e1' }),
    ...rows([['Name', '{name}'], ['Son / daughter of', '{father_name}'], ['City / village', '{address}']], { x: 72, y: 56, step: 7.5, lw: 28, vw: 58, size: 9.5, h: 6, rule: '#cbd5e1' }),
    PHOTO(163, 52, 35, 45, { stroke: KPS.deep, strokeWidth: 0.4, radius: 1 }),
    DETAILS(14, 81, 144, 16, [['result_percentage', 'Result / percentage'], ['overall_obtained', 'Obtained marks'], ['overall_total', 'Total marks']], { size: 9 }),
    T('Detail of subject(s): {exam_name}', 14, 101, 182, 5, { size: 9.5, weight: 700, color: KPS.ink }),
    TABLE('marks', 14, 107, 182, 76, [
      ['sr', 6, 'Sr.'], ['subject', 30], ['obj_total', 9, 'Total Oral'], ['subj_total', 9, 'Total Written'],
      ['att_total', 9, 'Total Attendance'], ['perf_total', 9, 'Total Class perf.'],
      ['obj_obtained', 9, 'Obtained Oral'], ['subj_obtained', 9, 'Obtained Written'],
      ['att_obtained', 9, 'Obtained Attendance'], ['perf_obtained', 9, 'Obtained Class perf.'], ['percent', 11, 'Result %'],
    ], { size: 9, total: true, totalLabel: 'TOTAL', stripe: '#f8fafc', hideEmpty: true }),
    TABLE('exams', 14, 188, 182, 30, [
      ['exam', 24, 'Examination(s)'], ['total', 8, 'Total'], ['obtained', 9, 'Obtained'], ['percentage', 9, '%'], ['grade', 7, 'Grade'],
      ['result', 9, 'Result'], ['class_position', 8, 'Class position'], ['section_position', 8, 'Section position'],
      ['class_strength', 8, 'Class strength'], ['attendance', 9, 'Attendance'],
    ], { size: 8, total: true, totalLabel: 'Overall Result' }),
    DETAILS(14, 222, 96, 11, [['result_declared_on', 'Result declared on'], ['date_of_issue', 'Date of issue']], { size: 8.5 }),
    T('{policy_note}', 14, 234.5, 96, 5, { size: 7.5, color: '#334155', italic: true }),
    R(114, 222, 82, 18, '', { stroke: '#334155', strokeWidth: 0.3, radius: 1 }),
    T('Remarks', 116, 223, 40, 4.5, { size: 8, weight: 700, color: KPS.ink }),
    T('{remarks}', 116, 227.5, 78, 12, { size: 9, valign: 'top', font: 'serif', italic: true }),
    T('Grades: {grade_scale}', 14, 243, 182, 4.5, { size: 7.5, color: '#64748b' }),
    T('This result card is issued provisionally; errors, misprinting and omissions will be considered on application.', 14, 248, 182, 4.5, { size: 7, color: '#64748b' }),
    ...sign(18, 266, 46, 'Form master', 8),
    // saved signatures (Digital signing, step 66; the Principal = Campus Admin line, stamp beside it):
    // the section's form master, the Controller, the Principal, empty when Manual; the QR check once
    // the results are published
    IMG('{sign_form_master}', 21, 252.5, 40, 13),
    IMG('{sign_exam_controller}', 85, 252.5, 40, 13),
    ...sign(82, 266, 46, 'Controller of Examinations', 8),
    IMG('{sign_principal}', 149, 252.5, 40, 13),
    IMG('{stamp}', 137, 250, 22, 22, { opacity: 0.9, rotate: -8 }),
    ...sign(146, 266, 46, 'Principal', 8),
    T("Parent's signature: ______________________", 14, 280, 182, 5, { size: 8, align: 'center', color: '#64748b' }),
    QR(182, 276, 14),
    T('Scan to check this DMC · {code}', 120, 285, 60, 4, { size: 6.5, align: 'right', color: '#64748b' }),
  ], { image: '{watermark}', imageFit: 'free', imageSize: 58, imageX: 50, imageY: 52, imageOpacity: 0.08, imageLayer: 'front' })],
})

// Fee card: half A4 lying, a row per month of the session
const feeCard = () => ({
  size: { w: 210, h: 148 },
  sides: [side('#ffffff', [
    R(0, 0, 210, 22, GRAD),
    ...crestBadge(6, 3, 16),
    T('{school_name}', 26, 3.5, 122, 8, { size: 13, weight: 700, color: '#ffffff', font: 'display', fit: true }),
    T('{campus_name} · {campus_phone}', 26, 11.5, 122, 5, { size: 7.5, color: '#e0f2fe', fit: true }),
    T('Fee card', 148, 3.5, 56, 8, { size: 15, weight: 800, color: '#ffffff', align: 'right', upper: true, spacing: 6 }),
    T('Session {session}', 148, 12, 56, 5, { size: 8, color: '#e0f2fe', align: 'right' }),
    PHOTO(6, 25, 35, 45, { stroke: KPS.indigo, strokeWidth: 0.3, radius: 1 }),
    ...rows([['Name', '{name}'], ["Father's name", '{father_name}'], ['Phone', '{phone}']], { x: 45, y: 26, step: 7, lw: 22, vw: 58, size: 8.5, h: 5.5, rule: '#cbd5e1' }),
    ...rows([['Class', '{class}'], ['GR No.', '{gr_no}'], ['Roll No.', '{roll_no}']], { x: 130, y: 26, step: 7, lw: 16, vw: 58, size: 8.5, h: 5.5, rule: '#cbd5e1' }),
    T('Charged {fee_charged} · Paid {fee_paid} · Owed now {fee_balance}', 45, 50, 159, 5, { size: 8, weight: 600, color: KPS.indigo }),
    TABLE('months', 6, 73, 198, 56, [
      ['month', 12], ['fee', 10], ['concession', 11], ['fine', 8], ['total', 10], ['paid', 10], ['paid_on', 12], ['receipt_no', 13], ['balance', 10], ['blank', 12, 'Signature'],
    ], { size: 8.5, total: true, stripe: '#f8fafc' }),
    T('Keep this card safe. Pay each month by the due date printed on the challan.', 6, 140, 140, 5, { size: 7, color: '#64748b', italic: true }),
    signPic('{sign_accountant}', 160, 140, 44, 9),
    ...sign(160, 140, 44, 'Accounts office'),
  ])],
})

// Entry test roll number slip: half A4 lying
const rollSlip = () => ({
  size: { w: 210, h: 148 },
  sides: [side('#ffffff', [
    R(4, 4, 202, 140, '', { stroke: '#111827', strokeWidth: 0.6 }),
    IMG('{letterhead}', 10, 7, 190, 18),
    T('Roll number slip · {test_name}', 10, 27, 190, 7, { size: 11, weight: 700, align: 'center', upper: true, color: KPS.ink, fit: true }),
    ...rows([
      ['Roll No.', '{test_roll_no}'], ['Form No.', '{form_no}'], ['Name', '{name}'], ["Father's name", '{father_name}'],
      ['Class applied for', '{class_applied}'], ['Test date', '{test_date} {test_time}'], ['Venue', '{venue}'],
    ], { x: 12, y: 38, step: 6.8, lw: 34, vw: 110, size: 9, h: 5.5, rule: '#cbd5e1' }),
    PHOTO(165, 36, 35, 45, { stroke: '#111827', strokeWidth: 0.4 }),
    TABLE('subjects', 12, 89, 110, 30, [['subject', 60], ['total_marks', 40]], { size: 9, total: true }),
    T('{instructions}', 128, 89, 72, 30, { size: 7.5, valign: 'top', color: '#334155' }),
    ...sign(14, 133, 46, 'Admissions office'),
    ...sign(150, 133, 46, 'Principal'),
  ])],
})

// Fee challan: A4 lying, three copies side by side (bank, school, student)
const challanCopy = (x, label) => {
  const w = 94
  return [
    R(x, 4, w, 202, '', { stroke: '#111827', strokeWidth: 0.4 }),
    IMG('{letterhead}', x + 2, 6, w - 4, 16),
    T('{campus_address} · {campus_phone}', x + 2, 22.5, w - 4, 4, { size: 6.5, align: 'center', color: '#334155', fit: true }),
    R(x + 2, 27, w - 4, 6, KPS.deep),
    T('{challan_title}', x + 4, 27, 40, 6, { size: 8.5, weight: 700, color: '#ffffff', upper: true, spacing: 2 }),
    T(label, x + w / 2, 27, w / 2 - 4, 6, { size: 8, weight: 700, color: '#ffffff', align: 'right', upper: true }),
    T('{challan_banks}', x + 2, 34.5, w - 4, 9, { size: 7, valign: 'top', weight: 600, fit: true }),
    DETAILS(x + 2, 44, w - 4, 42, [
      ['challan_no', 'Challan No'], ['challan_month', 'Month'], ['due_date', 'Due date'], ['name', 'Student'],
      ['father_name', 'Father'], ['gr_no', 'GR No'], ['class', 'Class'],
    ], { size: 8 }),
    TABLE('challan', x + 2, 89, w - 4, 62, [['sr', 10], ['description', 60], ['amount', 30]], { size: 8, total: true }),
    R(x + 2, 154, w - 4, 13, '', { stroke: '#111827', strokeWidth: 0.3 }),
    T('Payable by {due_date}', x + 4, 154.5, 56, 6, { size: 8.5, weight: 700 }),
    T('{challan_balance}', x + w - 36, 154.5, 32, 6, { size: 8.5, weight: 700, align: 'right' }),
    T('Payable after the due date', x + 4, 160.5, 56, 6, { size: 8 }),
    T('{challan_late_total|—}', x + w - 36, 160.5, 32, 6, { size: 8, align: 'right' }),
    T('{challan_note}', x + 2, 170, w - 4, 18, { size: 7, valign: 'top', color: '#334155' }),
    ...sign(x + 4, 197, 36, 'Depositor', 6.5),
    signPic('{sign_accountant}', x + w - 40, 197, 36, 8),
    ...sign(x + w - 40, 197, 36, 'Received by / stamp', 6.5),
  ]
}
const feeChallan = () => ({
  size: { w: 297, h: 210 },
  sides: [side('#ffffff', [...challanCopy(4, 'Bank copy'), ...challanCopy(101.5, 'School copy'), ...challanCopy(199, 'Student copy')])],
})

// Fee challan + fee card (cash at the school office): A4 lying, the school copy of the challan on
// the left; where the bank and student copies were, the student's fee card (a row per month)
const feeCardPart = (x) => {
  const w = 191.5
  const box = (i, label, value) => {
    const bx = x + 42 + i * 49
    return [
      R(bx, 67, 46.5, 13, '#eef2ff', { stroke: KPS.indigo, strokeWidth: 0.3, radius: 1.5 }),
      T(label, bx, 67.5, 46.5, 5, { size: 7.5, align: 'center', color: '#475569', weight: 600 }),
      T(value, bx, 72.5, 46.5, 7, { size: 11, align: 'center', color: KPS.ink, weight: 800, fit: true }),
    ]
  }
  return [
    R(x, 4, w, 202, '', { stroke: '#111827', strokeWidth: 0.4 }),
    R(x, 4, w, 20, GRAD),
    ...crestBadge(x + 3, 6, 16),
    T('{school_name}', x + 22, 6.5, 110, 8, { size: 13, weight: 700, color: '#ffffff', font: 'display', fit: true }),
    T('{campus_name} · {campus_phone}', x + 22, 14.5, 110, 5, { size: 7.5, color: '#e0f2fe', fit: true }),
    T('Fee card', x + 132, 6, 56, 8, { size: 15, weight: 800, color: '#ffffff', align: 'right', upper: true, spacing: 6 }),
    T('Session {session}', x + 132, 15, 56, 5, { size: 8, color: '#e0f2fe', align: 'right' }),
    R(x + 3, 27, w - 6, 6, KPS.deep),
    T('Student fee card', x + 5, 27, 80, 6, { size: 8.5, weight: 700, color: '#ffffff', upper: true, spacing: 2 }),
    T('Student copy', x + w / 2, 27, w / 2 - 5, 6, { size: 8, weight: 700, color: '#ffffff', align: 'right', upper: true }),
    PHOTO(x + 3, 36, 35, 45, { stroke: KPS.indigo, strokeWidth: 0.3, radius: 1 }),
    ...rows([['Name', '{name}'], ["Father's name", '{father_name}'], ['Phone', '{phone}']], { x: x + 42, y: 37, step: 7, lw: 22, vw: 58, size: 8.5, h: 5.5, rule: '#cbd5e1' }),
    ...rows([['Class', '{class}'], ['GR No.', '{gr_no}'], ['Roll No.', '{roll_no}']], { x: x + 126, y: 37, step: 7, lw: 18, vw: 44, size: 8.5, h: 5.5, rule: '#cbd5e1' }),
    T('This challan: {challan_no} · {challan_month} · due {due_date} · {challan_balance}', x + 42, 59, 146, 5, { size: 8, weight: 600, color: KPS.indigo, fit: true }),
    ...box(0, 'Charged (session)', '{fee_charged}'),
    ...box(1, 'Paid', '{fee_paid}'),
    ...box(2, 'Owed now', '{fee_balance}'),
    TABLE('months', x + 3, 84, w - 6, 100, [
      ['month', 12], ['fee', 10], ['concession', 11], ['fine', 8], ['total', 10], ['paid', 10], ['paid_on', 12], ['receipt_no', 13], ['balance', 10], ['blank', 12, 'Signature'],
    ], { size: 8.5, total: true, stripe: '#f8fafc' }),
    T('Fee is paid in cash at the school accounts office. Keep this card safe: it is the record of every month.', x + 3, 188, 128, 8, { size: 7, color: '#64748b', italic: true, valign: 'top' }),
    signPic('{sign_accountant}', x + w - 52, 199, 46, 11),
    ...sign(x + w - 52, 199, 46, 'Accounts office / stamp', 6.5),
  ]
}
const feeChallanWithCard = () => ({
  size: { w: 297, h: 210 },
  sides: [side('#ffffff', [...challanCopy(4, 'School copy'), ...feeCardPart(101.5)])],
})

// Fee receipt: half A4 lying, printed twice (parent copy, school copy)
const feeReceipt = () => ({
  size: { w: 210, h: 148 },
  sides: [side('#ffffff', [
    R(4, 4, 202, 140, '', { stroke: '#111827', strokeWidth: 0.5 }),
    IMG('{letterhead}', 10, 7, 190, 20),
    R(10, 29, 190, 7, KPS.deep),
    T('Fee receipt {receipt_no}', 13, 29, 110, 7, { size: 10, weight: 700, color: '#ffffff', upper: true, spacing: 2 }),
    T('{copy}', 120, 29, 77, 7, { size: 9, weight: 700, color: '#ffffff', align: 'right', upper: true }),
    DETAILS(10, 39, 128, 84, [
      ['receipt_date', 'Date'], ['name', 'Student'], ['father_name', 'Father'], ['gr_no', 'GR No'], ['class', 'Class'],
      ['challan_no', 'Challan'], ['challan_month', 'Month'], ['pay_method', 'Paid by'], ['reference_no', 'Reference No'],
      ['paid_into', 'Paid into'], ['balance_after', 'Balance after this payment'],
    ], { size: 8.5 }),
    R(143, 39, 57, 26, '#eef2ff', { stroke: KPS.indigo, strokeWidth: 0.4, radius: 2 }),
    T('Amount received', 143, 41, 57, 6, { size: 8.5, align: 'center', color: KPS.ink, weight: 600 }),
    T('{amount_paid}', 143, 48, 57, 13, { size: 17, align: 'center', color: KPS.ink, weight: 800, fit: true }),
    T('{voided}', 143, 68, 57, 14, { size: 9, align: 'center', color: '#b91c1c', weight: 700 }),
    T('Received by: {received_by}', 10, 130, 110, 6, { size: 8.5 }),
    signPic('{sign_received_by}', 150, 133, 46, 12),
    ...sign(150, 133, 46, 'Signature / stamp'),
  ])],
})

// Staff payslip: half A4 lying (two per page)
const payslip = () => ({
  size: { w: 210, h: 148 },
  sides: [side('#ffffff', [
    R(0, 0, 210, 22, GRAD),
    ...crestBadge(6, 3, 16),
    T('{school_name}', 26, 3.5, 122, 8, { size: 13, weight: 700, color: '#ffffff', font: 'display', fit: true }),
    T('{campus_name} · {campus_phone}', 26, 11.5, 122, 5, { size: 7.5, color: '#e0f2fe', fit: true }),
    T('Payslip', 148, 3.5, 56, 8, { size: 15, weight: 800, color: '#ffffff', align: 'right', upper: true, spacing: 6 }),
    T('{pay_month}', 148, 12, 56, 5, { size: 8.5, color: '#e0f2fe', align: 'right' }),
    ...rows([['Name', '{name}'], ['Month', '{pay_month}']], { x: 8, y: 26, step: 7, lw: 24, vw: 100, size: 9, h: 5.5, rule: '#cbd5e1' }),
    R(150, 26, 52, 7, '', { stroke: KPS.indigo, strokeWidth: 0.4, radius: 3.5 }),
    T('{pay_status}', 150, 26, 52, 7, { size: 9, weight: 700, color: KPS.indigo, align: 'center' }),
    TABLE('earnings', 8, 44, 94, 62, [['item', 65], ['amount', 35]], { size: 9, total: true, totalLabel: 'Gross' }),
    TABLE('deductions', 108, 44, 94, 62, [['item', 65], ['amount', 35]], { size: 9, total: true }),
    R(8, 110, 194, 10, '#eef2ff', { stroke: KPS.indigo, strokeWidth: 0.4, radius: 1.5 }),
    T('Net pay: {net_pay}', 12, 110, 186, 10, { size: 12, weight: 800, color: KPS.ink }),
    T('Note: {payslip_note}', 8, 122, 194, 6, { size: 8, color: '#334155' }),
    ...sign(14, 136, 46, 'Received by'),
    ...sign(150, 136, 46, 'Accounts / stamp'),
  ])],
})

// Fee clearance slip: half A4 lying, printed twice (student copy, office copy)
const clearanceSlip = () => ({
  size: { w: 210, h: 148 },
  sides: [side('#ffffff', [
    R(4, 4, 202, 140, '', { stroke: '#111827', strokeWidth: 0.5 }),
    IMG('{letterhead}', 10, 7, 190, 20),
    R(10, 29, 190, 7, KPS.deep),
    T('Fee clearance (account closed) No. {clearance_no}', 13, 29, 130, 7, { size: 9, weight: 700, color: '#ffffff', upper: true, fit: true }),
    T('{copy}', 140, 29, 57, 7, { size: 9, weight: 700, color: '#ffffff', align: 'right', upper: true }),
    DETAILS(10, 39, 148, 62, [
      ['name', 'Student'], ['father_name', 'Father'], ['gr_no', 'GR No'], ['class', 'Class'], ['session', 'Session'],
      ['left_on', 'Left school on'], ['billed_up_to', 'Fees billed up to'], ['fee_paid_total', 'Total fee paid'], ['closed_on', 'Account closed on'],
    ], { size: 8.5 }),
    PHOTO(165, 39, 35, 45, { stroke: '#111827', strokeWidth: 0.4 }),
    T('Certified that the above student owes no fee dues to the school and that the student\'s fee account has been closed by the accounts office. The school leaving certificate may be issued as far as fees are concerned.',
      10, 104, 190, 14, { size: 8.5, valign: 'top', lineHeight: 1.35 }),
    T('Note: {clearance_note}', 10, 119, 190, 5, { size: 8, color: '#334155' }),
    T('Closed by: {closed_by}', 66, 126, 80, 5, { size: 8 }),
    signPic('{sign_accountant}', 14, 136, 46, 10),
    ...sign(14, 136, 46, 'Accountant'),
    stampPic(146, 136, 16),
    signPic('{sign_principal}', 150, 136, 46, 10),
    ...sign(150, 136, 46, 'Principal / Campus Admin'),
  ])],
})

// Answer sheet cover: half A4 (two per page), stapled on the answer sheet
const answerCover = () => ({
  size: { w: 210, h: 148 },
  sides: [side('#ffffff', [
    R(4, 4, 202, 140, '', { stroke: '#111827', strokeWidth: 0.8 }),
    IMG('{letterhead}', 10, 7, 190, 18),
    T('Answer sheet · {exam_name}', 10, 27, 190, 8, { size: 12, weight: 700, align: 'center', upper: true, color: KPS.ink, fit: true }),
    DETAILS(10, 38, 148, 50, [
      ['exam_roll_no', 'Roll No.'], ['answer_sheet_no', 'Answer sheet No'], ['name', 'Name'], ['father_name', "Father's name"],
      ['class', 'Class'], ['subject', 'Subject'], ['paper_date', 'Date'],
    ], { size: 9.5 }),
    PHOTO(165, 38, 35, 45, { stroke: '#111827', strokeWidth: 0.4 }),
    ...[['Total marks', '{paper_total}'], ['Pass marks', '{paper_pass}'], ['Marks obtained', '']].flatMap(([label, value], i) => [
      R(35 + i * 47, 94, 47, 7, '#e8eaf6', { stroke: '#111827', strokeWidth: 0.3 }),
      T(label, 35 + i * 47, 94, 47, 7, { size: 9, weight: 700, align: 'center', color: KPS.ink }),
      R(35 + i * 47, 101, 47, 14, '', { stroke: '#111827', strokeWidth: 0.3 }),
      T(value, 35 + i * 47, 101, 47, 14, { size: 14, weight: 700, align: 'center' }),
    ]),
    T('Write your answers on the sheets attached. Do not write your name inside.', 10, 119, 190, 5, { size: 8, align: 'center', color: '#334155' }),
    ...sign(14, 135, 46, 'Invigilator'),
    ...sign(150, 135, 46, 'Examiner'),
  ])],
})

// Date sheet: A4 standing, one page per class
const dateSheet = () => ({
  size: { w: 210, h: 297 },
  sides: [side('#ffffff', [
    R(6, 6, 198, 285, '', { stroke: KPS.deep, strokeWidth: 0.8, radius: 2 }),
    IMG('{letterhead}', 12, 10, 186, 26),
    T('Date sheet · {exam_name}', 12, 39, 186, 9, { size: 15, weight: 700, color: KPS.ink, align: 'center', upper: true, fit: true }),
    T('Class {sheet_class} · {exam_from} to {exam_to}', 12, 48, 186, 6, { size: 10, align: 'center', color: '#475569', weight: 600 }),
    TABLE('papers', 14, 58, 182, 130, [['date', 18], ['day', 16], ['subject', 34], ['time', 20], ['total_marks', 12]], { size: 10, stripe: '#f8fafc' }),
    R(14, 193, 182, 66, '', { stroke: KPS.deep, strokeWidth: 0.25, radius: 1 }),
    T('Rules & regulations', 17, 195, 176, 5, { size: 9, weight: 700, color: KPS.deep, upper: true, spacing: 2 }),
    T('{exam_rules}', 17, 201, 176, 56, { size: 9, valign: 'top', color: '#1f2937', lineHeight: 1.3, fit: true }),
    signPic('{sign_exam_controller}', 20, 276, 50, 13),
    ...sign(20, 276, 50, 'Controller of Examinations', 8),
    stampPic(136, 276),
    signPic('{sign_principal}', 140, 276, 50, 13),
    ...sign(140, 276, 50, 'Principal', 8),
  ], { image: '{watermark}', imageFit: 'free', imageSize: 58, imageX: 50, imageY: 45, imageOpacity: 0.06, imageLayer: 'back' })],
})

// the ready-made design of a printout (the Fee card has no built-in layout: this is it)
export const presetFor = (kind) => PRESETS.find((p) => p.kind === kind)
// one ready-made design by its key (e.g. the fee challan print menu: 'fee-challan', 'fee-challan-card')
export const presetByKey = (key) => PRESETS.find((p) => p.key === key)

export const PRESETS = [
  { key: 'student-card', name: 'Student ID card', kind: 'id_card', audience: 'student', note: 'Standing card, front and back, photo and QR code', make: studentCard },
  { key: 'staff-card', name: 'Staff ID card', kind: 'id_card', audience: 'staff', note: 'Lying card, front and back, role and CNIC', make: staffCard },
  { key: 'character', name: 'Character certificate', kind: 'certificate', audience: 'student', note: 'A4 letter on the campus letterhead', make: characterCertificate },
  { key: 'bonafide', name: 'Bonafide certificate', kind: 'certificate', audience: 'student', note: 'A4 letter; purpose = the person’s own line', make: bonafideCertificate },
  { key: 'birth', name: 'Date of birth certificate', kind: 'certificate', audience: 'student', note: 'A4, date of birth from the admission record', make: birthCertificate },
  { key: 'leaving', name: 'School leaving certificate', kind: 'certificate', audience: 'student', note: 'A4, record details; reason = the person’s own line', make: leavingCertificate },
  { key: 'merit', name: 'Merit / position certificate', kind: 'certificate', audience: 'student', note: 'A4 lying, gold; position = the person’s own line', make: meritCertificate },
  { key: 'appreciation', name: 'Certificate of appreciation', kind: 'certificate', audience: 'any', note: 'A4 lying, for students or staff', make: appreciationCertificate },
  { key: 'admit-card', name: 'Admit card', kind: 'admit_card', audience: 'student', note: 'Half A4 (two per page), date sheet table, photo', make: admitCard },
  { key: 'result-card', name: 'Result card (DMC)', kind: 'result_card', audience: 'student', note: 'A4 marks sheet: Oral / Written marks, subject %, every exam of the session, overall result', make: resultCard },
  { key: 'fee-card', name: 'Fee card', kind: 'fee_card', audience: 'student', note: 'Half A4 lying, a row per month: fee, paid, receipt, balance', make: feeCard },
  { key: 'roll-slip', name: 'Entry test roll number slip', kind: 'roll_slip', audience: 'student', note: 'Half A4, applicant details, test subjects', make: rollSlip },
  { key: 'fee-challan', name: 'Fee challan', kind: 'fee_challan', audience: 'student', note: 'A4 lying, bank / school / student copies, challan lines, bank accounts', make: feeChallan },
  { key: 'fee-challan-card', name: 'Fee challan + fee card (cash)', kind: 'fee_challan', audience: 'student', note: 'A4 lying: the school copy of the challan, and the student’s fee card in place of the bank and student copies', make: feeChallanWithCard },
  { key: 'fee-receipt', name: 'Fee receipt', kind: 'fee_receipt', audience: 'student', note: 'Half A4, printed as parent copy and school copy', make: feeReceipt },
  { key: 'payslip', name: 'Staff payslip', kind: 'payslip', audience: 'staff', note: 'Half A4 (two per page), earnings and deductions, net pay', make: payslip },
  { key: 'clearance-slip', name: 'Fee clearance slip', kind: 'clearance_slip', audience: 'student', note: 'Half A4, printed as student copy and office copy', make: clearanceSlip },
  { key: 'answer-cover', name: 'Answer sheet cover', kind: 'answer_cover', audience: 'student', note: 'Half A4 (two per page), roll no, sheet no, marks boxes', make: answerCover },
  { key: 'date-sheet', name: 'Date sheet', kind: 'date_sheet', audience: 'student', note: 'A4, one page per class, papers and rules & regulations', make: dateSheet },
]

// ── The school's own documents (Printouts → Add document): a plain start to build on ──
// Letterhead, the document's name, the date, the person's details (+ photo on a page) and a
// signature line, scaled to the chosen page. Everything can be changed in the designer.
const tidy = (d) => {
  for (const sd of d.sides) for (const e of sd.elements) {
    for (const key of ['x', 'y', 'w', 'h']) e[key] = Math.round(e[key] * 10) / 10
    if (e.text) e.text.size = Math.round(e.text.size * 2) / 2
    if (e.table) e.table.size = Math.round(e.table.size * 2) / 2
  }
  return d
}
export const documentStarter = (w, h, audience = 'student') => tidy(makeDocument(w, h, audience))
const makeDocument = (w, h, audience) => {
  const m = Math.max(3, Math.round(Math.min(w, h) * 0.05))
  const k = Math.min(w, h) / 210 // 1 on A4 width
  const small = Math.max(w, h) < 120
  const rows = audience === 'staff'
    ? [['name', 'Name'], ['father_name', "Father's name"], ['role', 'Role'], ['cnic', 'CNIC'], ['employee_no', 'Employee No']]
    : [['name', 'Name'], ['father_name', "Father's name"], ['class', 'Class'], ['gr_no', 'GR No'], ['dob', 'Date of birth']]
  if (small) {
    return {
      size: { w, h },
      sides: [side('#ffffff', [
        T('{title}', m, m, w - 2 * m, h * 0.18, { size: 9, weight: 700, color: KPS.deep, align: 'center', upper: true, fit: true }),
        L(m, m + h * 0.2, w - 2 * m, KPS.indigo, 0.3),
        DETAILS(m, m + h * 0.25, w - 2 * m, h * 0.55, rows.slice(0, 3), { size: 6 }),
      ])],
    }
  }
  const headH = Math.min(36 * k, (w - 2 * m) / 5)
  const y1 = m + headH + 4 * k
  const photo = { w: 35 * Math.min(1, k * 1.2), h: 45 * Math.min(1, k * 1.2) }
  return {
    size: { w, h },
    sides: [side('#ffffff', [
      IMG('{letterhead}', m, m, w - 2 * m, headH),
      L(m, y1, w - 2 * m, KPS.indigo, 0.5),
      T('{title}', m, y1 + 4 * k, w - 2 * m, 12 * k, { size: Math.max(12, 20 * k), weight: 700, color: KPS.deep, align: 'center', upper: true, spacing: 2, font: 'display', fit: true }),
      T('Date: {issue_date}', w - m - 60 * k, y1 + 18 * k, 60 * k, 6 * k, { size: Math.max(7, 10 * k), color: '#475569', align: 'right' }),
      DETAILS(m, y1 + 28 * k, w - 2 * m - photo.w - 6 * k, 48 * k, rows, { size: Math.max(7, 10 * k) }),
      PHOTO(w - m - photo.w, y1 + 28 * k, photo.w, photo.h, { stroke: KPS.indigo, strokeWidth: 0.4, radius: 1.5 }),
      T('{extra}', m, y1 + 82 * k, w - 2 * m, 20 * k, { size: Math.max(7, 10 * k), color: '#111827', valign: 'top' }),
      L(w - m - 55 * k, h - m - 14 * k, 55 * k, '#334155', 0.3),
      T('Principal', w - m - 55 * k, h - m - 12 * k, 55 * k, 6 * k, { size: Math.max(7, 10 * k), align: 'center', color: '#334155' }),
      T('{campus_address} · {campus_phone}', m, h - m - 5 * k, w - 2 * m - 60 * k, 5 * k, { size: Math.max(6, 8 * k), color: '#64748b', fit: true }),
    ])],
  }
}
