const { KIND, COMMON_FIELDS } = require('./kinds');

const FIELD = /\{([a-z_]+)\}/g;
const empty = (v) => v === null || v === undefined || String(v).trim() === '';

// Fills {details}. A line with details that are all empty is left out ("Reason: {reason}" when no
// reason was typed); a value may hold several lines (the papers of a date sheet).
const fill = (template, data) => String(template ?? '').split('\n').flatMap((line) => {
  const used = [...line.matchAll(FIELD)].map((m) => m[1]);
  if (used.length && used.every((k) => empty(data[k]))) return [];
  return [line.replace(FIELD, (_, k) => (empty(data[k]) ? '' : String(data[k]))).replace(/ {2,}/g, ' ').trimEnd()];
}).join('\n').replace(/\n{3,}/g, '\n\n').trim();

// {details} in a wording that this message does not have
const unknownFields = (template, kindKey) => {
  const ok = new Set([...COMMON_FIELDS, ...(kindKey ? KIND[kindKey].fields : [])]);
  return [...new Set([...String(template ?? '').matchAll(/\{([^{}\n]*)\}/g)].map((m) => m[1]).filter((f) => !ok.has(f)))];
};

const pad = (n) => String(n).padStart(2, '0');
const asDate = (v) => (v instanceof Date ? v : new Date(`${String(v).slice(0, 10)}T00:00`));
const longDay = (v) => (v ? asDate(v).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '');
const shortDay = (v) => (v ? asDate(v).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
const plainDay = (v) => { if (!v) return ''; const d = asDate(v); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`; };
const clock = (t) => {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
};
const rupees = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

module.exports = { fill, unknownFields, longDay, shortDay, plainDay, clock, rupees, empty };
