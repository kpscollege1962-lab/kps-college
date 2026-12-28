const { Router } = require('express');
const { param, body, matchedData } = require('express-validator');
const authenticate = require('../../middlewares/authenticate');
const validate = require('../../middlewares/validate');
const ApiResponse = require('../../utils/ApiResponse');
const ApiError = require('../../utils/ApiError');
const { ReportLook } = require('../../models');
const { isGlobalUser } = require('../../utils/globalRole');

// /report-looks: the default look of each report in the print / export window. GET = every saved
// one (any signed-in user); PUT /:key {settings} / DELETE /:key = Super Admin, School Admin.
const router = Router();
const noTable = (err) => (err?.parent?.code ?? err?.original?.code) === 'ER_NO_SUCH_TABLE';

const HEADERS = ['default', 'english', 'urdu', 'combined', 'name', 'none'];
const FOOTERS = ['none', 'campus', 'custom'];
const PAPERS = ['A4', 'Legal', 'Letter', 'A3', 'A5'];
const clean = (s = {}) => ({
  header: HEADERS.includes(s.header) ? s.header : 'default',
  footer: FOOTERS.includes(s.footer) ? s.footer : 'none',
  footerText: String(s.footerText ?? '').slice(0, 300),
  printedOn: Boolean(s.printedOn),
  pageNumbers: Boolean(s.pageNumbers),
  paper: PAPERS.includes(s.paper) ? s.paper : 'A4',
  orientation: ['portrait', 'landscape', 'auto'].includes(s.orientation) ? s.orientation : 'auto',
  scale: Math.min(200, Math.max(30, Number(s.scale) || 100)),
  margin: Math.min(30, Math.max(0, Number(s.margin ?? 8))),
});
const keyRule = param('key').isString().isLength({ min: 1, max: 160 }).matches(/^[\w/-]+$/);

router.get('/', authenticate, async (req, res) => {
  try {
    const rows = await ReportLook.findAll();
    res.json(ApiResponse.success('Report looks', Object.fromEntries(rows.map((r) => [r.report_key, clean(r.settings)]))));
  } catch (err) {
    if (noTable(err)) return res.json(ApiResponse.success('Report looks', {}));
    throw err;
  }
});

const assertAdmin = async (req) => {
  if (!(await isGlobalUser(req.user.id))) throw new ApiError(403, 'Only the Super Admin / School Admin set the default look of a report');
};

router.put('/:key(*)', authenticate, keyRule, body('settings').isObject(), validate, async (req, res) => {
  await assertAdmin(req);
  const { key, settings } = matchedData(req);
  const value = clean(settings);
  const [row] = await ReportLook.findOrCreate({ where: { report_key: key }, defaults: { settings: value, updated_by: req.user.id } });
  await row.update({ settings: value, updated_by: req.user.id });
  res.json(ApiResponse.success('Saved as the default for this report', value));
});

router.delete('/:key(*)', authenticate, keyRule, validate, async (req, res) => {
  await assertAdmin(req);
  await ReportLook.destroy({ where: { report_key: matchedData(req).key } });
  res.json(ApiResponse.success('Default removed', null));
});

module.exports = router;
