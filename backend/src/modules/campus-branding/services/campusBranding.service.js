const { Campus } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { uploadExists } = require('../../../utils/localFiles');

// A picture whose file is gone (deleted folder, not copied to this computer) is left out, so the
// sheets print without it instead of showing a broken picture (and the JPG download still works).
const present = (url) => (url && uploadExists(url) ? url : null);

const TITLE_COLUMNS = {
  english:  'title_english_url',
  urdu:     'title_urdu_url',
  combined: 'title_combined_url',
};

const titleFor = (campus, variant) => {
  const column = TITLE_COLUMNS[variant];
  return column ? present(campus.get(column)) : null;
};

// ── Timetable prints (step 59) ──────────────────────────────────────────────────
// Each timetable print (Class-wise, Teacher-wise, Subject-wise, Rota) has its own header (which
// uploaded title) and the FIRST line of the footer (who signs: Principal, Controller of
// Examinations...); the rest of the footer text stays. Saved per campus in campuses.timetable_print.
const REPORTS = ['class', 'staff', 'subject', 'rota'];
const TITLES = ['english', 'urdu', 'combined', 'none'];
const DEFAULT_SIGNERS = [
  'Principal', 'Controller of Examinations', 'Section In-charge', 'Director',
  'Librarian', 'Chief Proctor', 'Accountant',
];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const firstLine = (text) => (text ? String(text).split('\n')[0].trim() || null : null);

// The saved settings filled with the defaults (the campus's title variant, the footer's own first line).
const timetablePrintOf = (campus) => {
  const saved = campus.get('timetable_print') || {};
  const footer = campus.get('footer_text') || '';
  const defaultTitle = TITLES.includes(campus.get('active_title_variant')) ? campus.get('active_title_variant') : 'none';
  const defaultSigner = firstLine(footer);
  const signers = Array.isArray(saved.signers) && saved.signers.length ? saved.signers : DEFAULT_SIGNERS;
  const reports = {};
  for (const key of REPORTS) {
    const r = saved.reports?.[key] ?? {};
    reports[key] = {
      title: TITLES.includes(r.title) ? r.title : defaultTitle,
      signer: r.signer !== undefined ? (r.signer || null) : defaultSigner,
    };
  }
  return { effectiveFrom: DATE_RE.test(saved.effectiveFrom ?? '') ? saved.effectiveFrom : null, signers, reports, defaultSigner };
};

const cleanText = (v, max) => (v == null ? null : String(v).replace(/\s+/g, ' ').trim().slice(0, max) || null);

// PUT /campuses/:campusId/timetable/print-settings {effectiveFrom?, signers?, reports?}
const saveTimetablePrint = async (campusId, body) => {
  const campus = await Campus.findByPk(campusId);
  if (!campus) throw new ApiError(404, 'Campus not found');
  const now = timetablePrintOf(campus);
  const next = { effectiveFrom: now.effectiveFrom, signers: now.signers, reports: now.reports };
  if (body.effectiveFrom !== undefined) {
    if (body.effectiveFrom && !DATE_RE.test(body.effectiveFrom)) throw new ApiError(422, 'Invalid date');
    next.effectiveFrom = body.effectiveFrom || null;
  }
  if (body.signers !== undefined) {
    const list = [...new Set((body.signers ?? []).map((s) => cleanText(s, 60)).filter(Boolean))];
    if (list.length > 25) throw new ApiError(422, 'At most 25 designations');
    next.signers = list.length ? list : DEFAULT_SIGNERS;
  }
  if (body.reports !== undefined) {
    for (const key of REPORTS) {
      const r = body.reports?.[key];
      if (!r) continue;
      if (r.title !== undefined && !TITLES.includes(r.title)) throw new ApiError(422, 'Invalid header');
      next.reports[key] = {
        title: r.title ?? next.reports[key].title,
        signer: r.signer !== undefined ? cleanText(r.signer, 60) : next.reports[key].signer,
      };
    }
  }
  await campus.update({ timetable_print: next });
  return printBrandingOf(campus);
};

const printBrandingOf = (campus) => {
  const titles = {
    english: titleFor(campus, 'english'),
    urdu: titleFor(campus, 'urdu'),
    combined: titleFor(campus, 'combined'),
  };
  return {
    timetableTitleUrl:  titleFor(campus, campus.get('active_title_variant')),
    assignmentTitleUrl: titleFor(campus, campus.get('assignment_title_variant')),
    watermarkUrl:       present(campus.get('watermark_url')),
    footerText:         campus.get('footer_text') || null,
    titles,
    timetablePrint:     timetablePrintOf(campus),
  };
};

// Everything the printed sheets need from a campus, in one small payload.
const getPrintBranding = async (campusId) => {
  const campus = await Campus.findByPk(campusId);
  if (!campus) throw new ApiError(404, 'Campus not found');
  return printBrandingOf(campus);
};

module.exports = { getPrintBranding, saveTimetablePrint, DEFAULT_SIGNERS };