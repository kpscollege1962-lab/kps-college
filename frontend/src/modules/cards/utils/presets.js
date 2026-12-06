// Ready-made designs in the school's colours. "Use this" copies one into a new template that can be
// changed freely; the ready-made ones themselves never change.
import { KPS, uid } from './design'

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
const side = (color, elements) => ({ background: { color, image: '', imageFit: 'cover', imageOpacity: 1 }, elements })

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
      PHOTO(15, 16, 24, 29, { stroke: '#ffffff', strokeWidth: 0.9, radius: 2 }),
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
      PHOTO(4, 15.5, 20, 25, { stroke: '#ffffff', strokeWidth: 0.7, radius: 1.5 }),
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
      ['Date of leaving', '{issue_date}'],
      ['Reason for leaving', '{extra}'],
      ['Conduct', 'Good'],
    ], { x: 24, y: 98, step: 11.5, lw: 54, vw: 108, size: 11.5, h: 8, labelColor: '#374151', font: 'serif', valueWeight: 700, rule: '#cbd5e1' }),
    T('Certified that the above details are correct according to the school record, and that no dues are outstanding against the student.',
      24, 206, 162, 18, { size: 11.5, color: '#1f2937', font: 'serif', lineHeight: 1.6, align: 'justify', valign: 'top' }),
    L(24, 248, 58),
    T('Office / Clerk', 24, 249.5, 58, 7, { size: 11, color: '#334155', align: 'center', weight: 600 }),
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
    L(181, 160, 66),
    T('Principal', 181, 161.5, 66, 6, { size: 10, color: '#334155', align: 'center', weight: 600 }),
    QR(22, 172, 15),
    T('No. {code}', 39, 182, 60, 5, { size: 7.5, color: '#94a3b8', font: 'mono' }),
  ])],
})

export const PRESETS = [
  { key: 'student-card', name: 'Student ID card', kind: 'id_card', audience: 'student', note: 'Standing card, front and back, photo and QR code', make: studentCard },
  { key: 'staff-card', name: 'Staff ID card', kind: 'id_card', audience: 'staff', note: 'Lying card, front and back, role and CNIC', make: staffCard },
  { key: 'character', name: 'Character certificate', kind: 'certificate', audience: 'student', note: 'A4 letter on the campus letterhead', make: characterCertificate },
  { key: 'leaving', name: 'School leaving certificate', kind: 'certificate', audience: 'student', note: 'A4, record details; reason = the person’s own line', make: leavingCertificate },
  { key: 'merit', name: 'Merit / position certificate', kind: 'certificate', audience: 'student', note: 'A4 lying, gold; position = the person’s own line', make: meritCertificate },
  { key: 'appreciation', name: 'Certificate of appreciation', kind: 'certificate', audience: 'any', note: 'A4 lying, for students or staff', make: appreciationCertificate },
]
