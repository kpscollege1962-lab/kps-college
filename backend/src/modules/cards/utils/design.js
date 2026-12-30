// Cards & certificates: checks a design sent by the designer before it is saved.
// design = { size: { w, h } (mm), sides: [{ background: { color, image, imageFit, imageOpacity }, elements: [...] }] }
// Elements are drawn by the browser as plain boxes (text is text, never HTML), so the check only
// keeps the shape sane: known element types, numbers in range, picture links that are ours.
const ApiError = require('../../../utils/ApiError');

const TYPES = new Set(['text', 'image', 'photo', 'shape', 'qr', 'table']);

// table = a list filled from the printout's data (one row per paper / subject / month).
// Columns: the source's own keys, or 'blank' (an empty column, e.g. for a signature).
const TABLE_SOURCES = {
  papers: ['date', 'day', 'subject', 'time', 'start', 'end', 'total_marks', 'pass_marks', 'pass_percent'],
  marks: ['sr', 'subject', 'total_marks', 'obj_total', 'subj_total', 'att_total', 'perf_total', 'pass_marks', 'obtained', 'obj_obtained', 'subj_obtained', 'att_obtained', 'perf_obtained', 'percent', 'grade', 'status'],
  exams: ['exam', 'total', 'obtained', 'percentage', 'grade', 'result', 'class_position', 'section_position', 'class_strength', 'attendance'],
  months: ['month', 'fee', 'concession', 'arrears', 'fine', 'total', 'paid', 'balance', 'paid_on', 'receipt_no', 'status'],
  subjects: ['subject', 'total_marks', 'pass_marks'],
  details: ['label', 'value'], // one row per chosen field (table.rows)
  challan: ['sr', 'description', 'amount'], // fee challan lines
  earnings: ['item', 'amount'], // payslip
  deductions: ['item', 'amount'], // payslip
};
const MAX_ELEMENTS = 150;

const num = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};
const str = (v, max = 60) => (typeof v === 'string' ? v.slice(0, max) : undefined);
// pictures: our uploads, the school crest, the campus letterhead / watermark fields, or https links
const SRC = /^(\/uploads\/[\w./-]+|\/kps-logo\.png|\/favicon-\d+\.png|\{(letterhead|title_english|title_urdu|title_combined|watermark|photo|sign_form_master|sign_principal|sign_exam_controller|sign_accountant|sign_received_by|stamp)\}|https:\/\/[^\s"'<>]+)$/;
const src = (v) => {
  const s = typeof v === 'string' ? v.trim() : '';
  // links made absolute by the frontend (http://host/uploads/...) are stored relative again
  const rel = s.replace(/^https?:\/\/[^/]+(\/uploads\/)/, '$1');
  return SRC.test(rel) ? rel.slice(0, 500) : '';
};

// letter case (like Word's change case): as typed | UPPER | lower | Each Word | Sentence
const CASES = ['none', 'upper', 'lower', 'title', 'sentence'];
const caseOf = (v, fallback = 'none') => (CASES.includes(v) ? v : fallback);

const cleanText = (t = {}) => ({
  content: typeof t.content === 'string' ? t.content.slice(0, 3000) : '',
  font: str(t.font, 20) ?? 'sans',
  size: num(t.size, 3, 200, 10),
  weight: num(t.weight, 100, 900, 400),
  italic: Boolean(t.italic),
  underline: Boolean(t.underline),
  color: str(t.color, 40) ?? '#000000',
  align: ['left', 'center', 'right', 'justify'].includes(t.align) ? t.align : 'left',
  valign: ['top', 'middle', 'bottom'].includes(t.valign) ? t.valign : 'top',
  upper: Boolean(t.upper),
  textCase: caseOf(t.textCase, t.upper ? 'upper' : 'none'),
  spacing: num(t.spacing, -5, 30, 0),
  lineHeight: num(t.lineHeight, 0.6, 4, 1.2),
  fit: Boolean(t.fit),
});

const cleanTable = (t = {}) => {
  const source = Object.prototype.hasOwnProperty.call(TABLE_SOURCES, t.source) ? t.source : 'papers';
  const allowed = new Set([...TABLE_SOURCES[source], 'blank']);
  const columns = (Array.isArray(t.columns) ? t.columns : [])
    .filter((c) => c && allowed.has(c.key))
    .slice(0, 12)
    .map((c) => ({
      key: c.key,
      label: str(c.label, 60) ?? '',
      width: num(c.width, 1, 100, 10),
      align: ['left', 'center', 'right'].includes(c.align) ? c.align : 'left',
      case: c.case === 'table' ? 'table' : caseOf(c.case, 'table'), // 'table' = the table's row letters
      bold: Boolean(c.bold), // this column's rows in bold
    }));
  return {
    source,
    columns: columns.length ? columns : [{ key: TABLE_SOURCES[source][0], label: '', width: 10, align: 'left' }],
    font: str(t.font, 20) ?? 'sans',
    size: num(t.size, 3, 40, 9),
    color: str(t.color, 40) ?? '#111827',
    headFill: str(t.headFill, 200) ?? '',
    headColor: str(t.headColor, 40) ?? '#111827',
    border: str(t.border, 40) ?? '#334155',
    borderWidth: num(t.borderWidth, 0, 3, 0.2),
    stripe: str(t.stripe, 40) ?? '',
    rowHeight: num(t.rowHeight, 0, 40, 0), // 0 = as the text needs
    total: source === 'details' ? false : Boolean(t.total),
    totalLabel: str(t.totalLabel, 40) ?? 'Total',
    // columns empty in every row (and the total row) are left out, e.g. Attendance on a paper without weightage
    hideEmpty: Boolean(t.hideEmpty),
    headCase: caseOf(t.headCase),
    bodyCase: caseOf(t.bodyCase),
    // bold: headings and total row bold unless switched off; rows plain unless switched on
    headBold: t.headBold !== false,
    bodyBold: Boolean(t.bodyBold),
    totalBold: t.totalBold !== false,
    // Details: [{ key: a field name, label }]
    ...(source === 'details' ? {
      rows: (Array.isArray(t.rows) ? t.rows : [])
        .filter((r) => r && typeof r.key === 'string' && /^[a-z0-9_]{1,40}$/.test(r.key))
        .slice(0, 25)
        .map((r) => ({ key: r.key, label: str(r.label, 60) ?? '' })),
    } : {}),
  };
};

const cleanElement = (e, i) => {
  if (!e || typeof e !== 'object' || !TYPES.has(e.type)) return null;
  const out = {
    id: str(e.id, 40) || `e${i}`,
    type: e.type,
    name: str(e.name, 60),
    x: num(e.x, -600, 1200, 0),
    y: num(e.y, -600, 1200, 0),
    w: num(e.w, 0.2, 1200, 20),
    h: num(e.h, 0.2, 1200, 10),
    rotate: num(e.rotate, -360, 360, 0),
    opacity: num(e.opacity, 0, 1, 1),
    hidden: Boolean(e.hidden),
    locked: Boolean(e.locked),
    fill: str(e.fill, 200) ?? '', // a colour or a CSS gradient
    stroke: str(e.stroke, 40) ?? '',
    strokeWidth: num(e.strokeWidth, 0, 20, 0),
    radius: num(e.radius, 0, 600, 0),
  };
  if (e.type === 'text') out.text = cleanText(e.text);
  if (e.type === 'shape') out.shape = ['rect', 'ellipse', 'line'].includes(e.shape) ? e.shape : 'rect';
  if (e.type === 'image') { out.src = src(e.src); out.fit = e.fit === 'cover' ? 'cover' : 'contain'; }
  if (e.type === 'photo') out.fit = e.fit === 'contain' ? 'contain' : 'cover';
  if (e.type === 'qr') { out.fill = out.fill || '#ffffff'; out.color = str(e.color, 40) ?? '#000000'; }
  if (e.type === 'table') out.table = cleanTable(e.table);
  return out;
};

const cleanDesign = (design) => {
  if (!design || typeof design !== 'object') throw new ApiError(422, 'The design is missing');
  const w = num(design.size?.w, 20, 600, NaN);
  const h = num(design.size?.h, 20, 600, NaN);
  if (!Number.isFinite(w) || !Number.isFinite(h)) throw new ApiError(422, 'The card size is not valid');
  const sides = Array.isArray(design.sides) ? design.sides.slice(0, 2) : [];
  if (!sides.length) throw new ApiError(422, 'The design has no side');
  return {
    size: { w, h },
    sides: sides.map((side) => {
      const list = Array.isArray(side?.elements) ? side.elements : [];
      if (list.length > MAX_ELEMENTS) throw new ApiError(422, `At most ${MAX_ELEMENTS} items on one side`);
      const bg = side?.background ?? {};
      return {
        background: {
          color: str(bg.color, 200) ?? '#ffffff', // a colour or a CSS gradient
          image: src(bg.image),
          imageFit: ['contain', 'free'].includes(bg.imageFit) ? bg.imageFit : 'cover',
          imageOpacity: num(bg.imageOpacity, 0, 1, 1),
          // placed freely: size = % of the card's width, X / Y = where its middle sits (% of the card)
          imageSize: num(bg.imageSize, 5, 200, 60),
          imageX: num(bg.imageX, -20, 120, 50),
          imageY: num(bg.imageY, -20, 120, 50),
          imageLayer: bg.imageLayer === 'front' ? 'front' : 'back', // front = over tables and boxes
        },
        elements: list.map(cleanElement).filter(Boolean),
      };
    }),
  };
};

module.exports = { cleanDesign, TABLE_SOURCES };
