// Cards & certificates: design helpers. Every position and size is in millimetres; text size in pt.
import '@fontsource/cinzel/400.css'
import '@fontsource/cinzel/700.css'
import '@fontsource/great-vibes/400.css'
import '@fontsource/playfair-display/400.css'
import '@fontsource/playfair-display/700.css'
import '@fontsource/playfair-display/400-italic.css'
import '@fontsource/lora/400.css'
import '@fontsource/lora/700.css'
import '@fontsource/lora/400-italic.css'
import '@fontsource/merriweather/400.css'
import '@fontsource/merriweather/700.css'
import '@fontsource/montserrat/400.css'
import '@fontsource/montserrat/700.css'
import '@fontsource/oswald/400.css'
import '@fontsource/oswald/700.css'
import '@fontsource/dancing-script/400.css'
import '@fontsource/dancing-script/700.css'
import { SCRIPT_FONTS } from '@/lib/scriptFonts'

export const KPS = { ink: '#1c1f52', deep: '#24275f', indigo: '#3b3f98', sky: '#0ea5e9', gold: '#b8860b', paper: '#fffdf6' }

export const FONTS = [
  { key: 'sans', label: 'Plain (Geist)', css: "'Geist Variable', 'Segoe UI', Arial, sans-serif" },
  { key: 'serif', label: 'Classic (Playfair)', css: "'Playfair Display', Georgia, 'Times New Roman', serif" },
  { key: 'display', label: 'Title (Cinzel)', css: "'Cinzel', 'Times New Roman', serif" },
  { key: 'script', label: 'Handwriting (Great Vibes)', css: "'Great Vibes', 'Brush Script MT', cursive" },
  { key: 'lora', label: 'Book (Lora)', css: "'Lora', Georgia, serif" },
  { key: 'merriweather', label: 'Newspaper (Merriweather)', css: "'Merriweather', Georgia, serif" },
  { key: 'times', label: 'Times New Roman', css: "'Times New Roman', Times, serif" },
  { key: 'montserrat', label: 'Modern (Montserrat)', css: "'Montserrat', 'Segoe UI', Arial, sans-serif" },
  { key: 'oswald', label: 'Tall titles (Oswald)', css: "'Oswald', 'Arial Narrow', sans-serif" },
  { key: 'dancing', label: 'Signature (Dancing Script)', css: "'Dancing Script', 'Brush Script MT', cursive" },
  { key: 'urdu', label: 'Urdu (Nastaliq)', css: SCRIPT_FONTS.ur.css },
  { key: 'pashto', label: 'Pashto (Naskh)', css: SCRIPT_FONTS.ps.css },
  { key: 'arabic', label: 'Arabic (Amiri)', css: SCRIPT_FONTS.ar.css },
  { key: 'mono', label: 'Numbers (mono)', css: "ui-monospace, 'Courier New', monospace" },
]
export const fontCss = (key) => (FONTS.find((f) => f.key === key) ?? FONTS[0]).css

export const SIZES = [
  { key: 'card-p', label: 'ID card, standing (54 × 86 mm)', w: 54, h: 85.6 },
  { key: 'card-l', label: 'ID card, lying (86 × 54 mm)', w: 85.6, h: 54 },
  { key: 'a4-p', label: 'A4 standing (210 × 297 mm)', w: 210, h: 297 },
  { key: 'a4-l', label: 'A4 lying (297 × 210 mm)', w: 297, h: 210 },
  { key: 'a5-p', label: 'A5 standing (148 × 210 mm)', w: 148, h: 210 },
  { key: 'a5-l', label: 'A5 lying (210 × 148 mm)', w: 210, h: 148 },
  { key: 'half-a4-l', label: 'Half A4 lying, 2 on a page (297 × 105 mm)', w: 297, h: 105 },
]
export const sizeKey = (size) => SIZES.find((s) => Math.abs(s.w - size.w) < 0.5 && Math.abs(s.h - size.h) < 0.5)?.key ?? 'custom'
export const isCardSize = (size) => Math.max(size.w, size.h) < 100

// How a (non-ID-card) design goes on A4 paper: as many copies as fit, standing or lying, whichever
// holds more (no margins; 0.6 mm slack for typed sizes such as 148.6). per = 1: its own page size.
export const A4 = { w: 210, h: 297 }
export const sheetFit = (size) => {
  const fit = (W, H) => {
    const cols = Math.floor((W + 0.6) / size.w)
    const rows = Math.floor((H + 0.6) / size.h)
    return { W, H, cols, rows, per: cols * rows }
  }
  const standing = { ...fit(A4.w, A4.h), orientation: 'portrait' }
  const lying = { ...fit(A4.h, A4.w), orientation: 'landscape' }
  const best = lying.per > standing.per ? lying : standing
  return best.per >= 2 ? best : { per: 1 }
}

export const KINDS = {
  id_card: 'ID card', certificate: 'Certificate', other: 'Other',
  admit_card: 'Admit card', result_card: 'Result card (DMC)', fee_card: 'Fee card', roll_slip: 'Roll number slip',
  fee_challan: 'Fee challan', fee_receipt: 'Fee receipt', payslip: 'Staff payslip', clearance_slip: 'Fee clearance slip',
  answer_cover: 'Answer sheet cover', date_sheet: 'Date sheet',
  document: 'Document',
}
// issued to people (Issue cards) vs designs for a printout made elsewhere (Printouts tab)
export const ISSUED_KINDS = ['id_card', 'certificate', 'other']
export const PRINTOUT_KINDS = [
  'admit_card', 'result_card', 'fee_card', 'roll_slip',
  'fee_challan', 'fee_receipt', 'payslip', 'clearance_slip', 'answer_cover', 'date_sheet',
]
export const isPrintoutKind = (kind) => PRINTOUT_KINDS.includes(kind)
// printouts about a staff member (the others are about a student)
export const STAFF_PRINTOUTS = ['payslip']
// who a template of this kind is for (printouts are fixed; others keep their own choice)
export const audienceOfKind = (kind, audience) => (STAFF_PRINTOUTS.includes(kind) ? 'staff' : PRINTOUT_KINDS.includes(kind) ? 'student' : audience)
// the school's own documents (admission form, bonafide letter, library card …): added and printed
// on the Printouts tab for chosen students or staff; never issued
export const DOCUMENT_KINDS = ['document']
export const isDocumentKind = (kind) => DOCUMENT_KINDS.includes(kind)
export const isIssuedKind = (kind) => ISSUED_KINDS.includes(kind)
// where each printout is printed from (shown on the Printouts tab)
export const PRINTOUTS = {
  admit_card: { label: 'Admit card', where: 'Examination → Roll numbers & admit cards, and the student\'s My exams' },
  result_card: { label: 'Result card (DMC)', where: 'Examination → Results & DMCs, and the student\'s My exams' },
  fee_card: { label: 'Fee card', where: 'Fees → Collect fee (one student) and Challans (a whole class)' },
  roll_slip: { label: 'Roll number slip', where: 'Entry tests → Applicants' },
  fee_challan: { label: 'Fee challan', where: 'Fees → Collect fee and Challans, and the student\'s My fees (family challans keep the built-in layout)' },
  fee_receipt: { label: 'Fee receipt', where: 'Fees → Collect fee (after a payment, and from the history)' },
  payslip: { label: 'Staff payslip', where: 'Accounts → Payroll, and the staff member\'s My payslips' },
  clearance_slip: { label: 'Fee clearance slip', where: 'Fees → Collect fee / Clearance, when an account is closed for the SLC' },
  answer_cover: { label: 'Answer sheet cover', where: 'Examination → Award lists (one per student)' },
  date_sheet: { label: 'Date sheet', where: 'Examination → Date sheet (one page per class)' },
}
export const AUDIENCES = { student: 'Students', staff: 'Staff', any: 'Students or staff' }

export const PT_TO_MM = 25.4 / 72
export const PX_PER_MM = 96 / 25.4

let counter = 0
export const uid = () => `e${Date.now().toString(36)}${(counter++).toString(36)}`

const base = (x, y, w, h) => ({ id: uid(), x, y, w, h, rotate: 0, opacity: 1, hidden: false, locked: false, fill: '', stroke: '', strokeWidth: 0, radius: 0 })

export const newText = (content = 'Text', over = {}) => ({
  ...base(over.x ?? 5, over.y ?? 5, over.w ?? 40, over.h ?? 8),
  type: 'text',
  text: { content, font: 'sans', size: 10, weight: 400, italic: false, underline: false, color: '#111827', align: 'left', valign: 'middle', upper: false, spacing: 0, lineHeight: 1.2, fit: false, ...(over.text ?? {}) },
  ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'text')),
})
export const newShape = (shape = 'rect', over = {}) => ({
  ...base(5, 5, shape === 'line' ? 40 : 30, shape === 'line' ? 0.6 : 20),
  type: 'shape', shape, fill: shape === 'line' ? KPS.indigo : '#dbeafe', ...over,
})
export const newImage = (src = '/kps-logo.png', over = {}) => ({ ...base(5, 5, 20, 20), type: 'image', src, fit: 'contain', ...over })
// passport photo: 35 × 45 mm (cards smaller than that get the same shape, as big as fits)
export const PASSPORT = { w: 35, h: 45 }
export const passportBox = (size) => {
  const k = Math.min(1, ((size?.w ?? 210) - 10) / PASSPORT.w, ((size?.h ?? 297) - 10) / PASSPORT.h)
  return { w: Math.round(PASSPORT.w * k * 10) / 10, h: Math.round(PASSPORT.h * k * 10) / 10 }
}
export const newPhoto = (over = {}) => ({ ...base(5, 5, PASSPORT.w, PASSPORT.h), type: 'photo', fit: 'cover', stroke: KPS.indigo, strokeWidth: 0.4, radius: 1.5, ...over })
export const newQr = (over = {}) => ({ ...base(5, 5, 16, 16), type: 'qr', fill: '#ffffff', color: '#000000', ...over })
// a list filled from the printout (papers, subject marks, fee months …); columns from TABLE_SOURCES
export const newTable = (source, columns, over = {}) => ({
  ...base(5, 5, 100, 40),
  type: 'table',
  table: {
    source, columns, font: 'sans', size: 9, color: '#111827', headFill: '#e8eaf6', headColor: KPS.ink,
    border: '#334155', borderWidth: 0.2, stripe: '', rowHeight: 0, total: false, totalLabel: 'Total', ...(over.table ?? {}),
  },
  ...Object.fromEntries(Object.entries(over).filter(([k]) => k !== 'table')),
})

// background: imageFit cover | contain | free (placed: imageSize % of the width, imageX / imageY = its
// middle in % of the card), imageLayer back | front (in front = over tables and boxes)
export const blankSide = (color = '#ffffff') => ({ background: { color, image: '', imageFit: 'cover', imageOpacity: 1, imageSize: 60, imageX: 50, imageY: 50, imageLayer: 'back' }, elements: [] })
export const blankDesign = (w = 85.6, h = 54) => ({ size: { w, h }, sides: [blankSide()] })

export const ELEMENT_LABEL = { text: 'Text', image: 'Picture', photo: 'Photo', shape: 'Shape', qr: 'QR code', table: 'Table' }
// digital signatures (step 52): pictures filled in once that person has signed (empty before)
export const SIGNATURE_SRC = {
  '{sign_form_master}': 'Form master', '{sign_exam_controller}': 'Controller of Examinations', '{sign_principal}': 'Principal',
  '{sign_accountant}': 'Accountant', '{sign_received_by}': 'Received by', '{stamp}': 'School stamp',
}
// the signature pictures each kind of design may hold (printed when that kind is set to Digital in
// Campus settings → Signatures, step 66): DMCs the section's form master, the Controller, the
// Principal (= Campus Admin, stamp beside it); certificates the Principal; exam office papers the
// Controller + Principal; fee papers the Accountant (receipts: whoever received the money)
const KIND_SIGNATURES = {
  result_card: ['{sign_form_master}', '{sign_exam_controller}', '{sign_principal}', '{stamp}'],
  certificate: ['{sign_principal}', '{stamp}'],
  admit_card: ['{sign_exam_controller}', '{sign_principal}', '{stamp}'],
  date_sheet: ['{sign_exam_controller}', '{sign_principal}', '{stamp}'],
  fee_challan: ['{sign_accountant}', '{stamp}'],
  fee_card: ['{sign_accountant}', '{stamp}'],
  fee_receipt: ['{sign_received_by}', '{sign_accountant}', '{stamp}'],
  clearance_slip: ['{sign_accountant}', '{sign_principal}', '{stamp}'],
}
export const signaturesForKind = (kind) => KIND_SIGNATURES[kind] ?? []

export const elementTitle = (e) => e.name || (e.type === 'image' && SIGNATURE_SRC[e.src] ? (e.src === '{stamp}' ? 'School stamp' : `Signature: ${SIGNATURE_SRC[e.src]}`) : null) || (e.type === 'text' ? (e.text?.content || 'Text').replace(/\s+/g, ' ').slice(0, 28) : e.type === 'shape' ? ({ rect: 'Box', ellipse: 'Circle', line: 'Line' })[e.shape] : ELEMENT_LABEL[e.type])

// deep copy (designs are plain JSON)
export const clone = (v) => JSON.parse(JSON.stringify(v))

// ── changing a design (always a new object: the designer keeps old ones for undo) ──
export const round1 = (v) => Math.round(v * 10) / 10

const mergeEl = (e, patch) => ({ ...e, ...patch, ...(patch.text ? { text: { ...e.text, ...patch.text } } : {}) })

export const updateSide = (design, side, fn) => ({ ...design, sides: design.sides.map((s, i) => (i === side ? fn(s) : s)) })
export const updateElement = (design, side, id, patch) => updateSide(design, side, (s) => ({
  ...s, elements: s.elements.map((e) => (e.id === id ? mergeEl(e, patch) : e)),
}))
export const addElement = (design, side, el) => updateSide(design, side, (s) => ({ ...s, elements: [...s.elements, el] }))
export const removeElement = (design, side, id) => updateSide(design, side, (s) => ({ ...s, elements: s.elements.filter((e) => e.id !== id) }))

// 'up' / 'down' one place, 'top' / 'bottom' (later in the list = drawn on top)
export const moveElement = (design, side, id, where) => updateSide(design, side, (s) => {
  const list = [...s.elements]
  const i = list.findIndex((e) => e.id === id)
  if (i < 0) return s
  const [el] = list.splice(i, 1)
  const to = { up: Math.min(i + 1, list.length), down: Math.max(i - 1, 0), top: list.length, bottom: 0 }[where] ?? i
  list.splice(to, 0, el)
  return { ...s, elements: list }
})

// a new size: everything is stretched with it (positions, sizes, text)
export const resizeDesign = (design, w, h) => {
  const rx = w / design.size.w
  const ry = h / design.size.h
  const rt = Math.sqrt(rx * ry)
  return {
    ...design,
    size: { w, h },
    sides: design.sides.map((s) => ({
      ...s,
      elements: s.elements.map((e) => ({
        ...e,
        x: round1(e.x * rx), y: round1(e.y * ry), w: round1(e.w * rx), h: e.type === 'shape' && e.shape === 'line' ? e.h : round1(e.h * ry),
        ...(e.text ? { text: { ...e.text, size: round1(e.text.size * rt) } } : {}),
        ...(e.table ? { table: { ...e.table, size: round1(e.table.size * rt), rowHeight: round1((e.table.rowHeight ?? 0) * ry) } } : {}),
      })),
    })),
  }
}
