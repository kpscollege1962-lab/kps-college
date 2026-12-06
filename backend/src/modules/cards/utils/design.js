// Cards & certificates: checks a design sent by the designer before it is saved.
// design = { size: { w, h } (mm), sides: [{ background: { color, image, imageFit, imageOpacity }, elements: [...] }] }
// Elements are drawn by the browser as plain boxes (text is text, never HTML), so the check only
// keeps the shape sane: known element types, numbers in range, picture links that are ours.
const ApiError = require('../../../utils/ApiError');

const TYPES = new Set(['text', 'image', 'photo', 'shape', 'qr']);
const MAX_ELEMENTS = 150;

const num = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};
const str = (v, max = 60) => (typeof v === 'string' ? v.slice(0, max) : undefined);
// pictures: our uploads, the school crest, the campus letterhead / watermark fields, or https links
const SRC = /^(\/uploads\/[\w./-]+|\/kps-logo\.png|\/favicon-\d+\.png|\{(letterhead|watermark|photo)\}|https:\/\/[^\s"'<>]+)$/;
const src = (v) => {
  const s = typeof v === 'string' ? v.trim() : '';
  // links made absolute by the frontend (http://host/uploads/...) are stored relative again
  const rel = s.replace(/^https?:\/\/[^/]+(\/uploads\/)/, '$1');
  return SRC.test(rel) ? rel.slice(0, 500) : '';
};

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
  spacing: num(t.spacing, -5, 30, 0),
  lineHeight: num(t.lineHeight, 0.6, 4, 1.2),
  fit: Boolean(t.fit),
});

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
          imageFit: bg.imageFit === 'contain' ? 'contain' : 'cover',
          imageOpacity: num(bg.imageOpacity, 0, 1, 1),
        },
        elements: list.map(cleanElement).filter(Boolean),
      };
    }),
  };
};

module.exports = { cleanDesign };
