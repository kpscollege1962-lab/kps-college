const { Router } = require('express');
const { query, body, matchedData } = require('express-validator');
const authenticate = require('../../../middlewares/authenticate');
const { fromRequest } = require('../../../middlewares/scopedAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const ApiResponse = require('../../../utils/ApiResponse');
const outbox = require('../services/outbox.service');
const { sendTestEmail } = require('../services/sender.service');
const { wrongNumbers } = require('../services/people.service');
const { KINDS } = require('../utils/kinds');

// /messages?campusId=: messages to parents and staff. Without a campusId = both campuses (only the
// global accounts have rights then). read Message = see them, send Message = send / leave out,
// update MessageSettings = the settings page.
const router = Router();
const campus = (from) => from('campusId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt();
const guard = (action, subject, rules = []) => [authenticate, fromRequest, campus(query), ...rules, validate, requirePermission(action, subject)];
const KEYS = KINDS.map((k) => k.key);
const kind = query('kind').optional({ values: 'falsy' }).isIn(KEYS);
const ids = [body('ids').isArray({ min: 1, max: 500 }), body('ids.*').isInt({ min: 1 }).toInt()];
const answer = (message, run) => async (req, res) => res.json(ApiResponse.success(message, await run({
  ...matchedData(req, { locations: ['query', 'body'] }), ability: req.ability, userId: req.user.id,
  // the SAME campus the rights were built for (fromRequest), wherever it was sent
  campusId: parseInt(req.query.campusId ?? req.body?.campusId, 10) || null,
})));

router.get('/summary', ...guard('read', 'Message'), answer('Messages', outbox.summary));
router.get('/to-send', ...guard('read', 'Message', [kind]), answer('To send', outbox.toSend));
router.get('/history', ...guard('read', 'Message', [
  kind,
  query('status').optional({ values: 'falsy' }).isIn(['waiting', 'sent', 'failed', 'skipped']),
  query('channel').optional({ values: 'falsy' }).isIn(['whatsapp', 'email']),
  query(['from', 'to']).optional({ values: 'falsy' }).isISO8601().withMessage('A date').customSanitizer((v) => (v ? String(v).slice(0, 10) : undefined)),
  query('q').optional({ values: 'falsy' }).isString().trim().isLength({ max: 80 }),
  query('page').optional().isInt({ min: 1, max: 100000 }).toInt(),
]), answer('History', outbox.history));
router.get('/wrong-numbers', ...guard('read', 'Message'), answer('Wrong numbers', ({ campusId, ability }) => wrongNumbers({ campusId, withStaff: ability.can('read', 'Staff') })));

router.post('/sent', ...guard('send', 'Message', ids), answer('Marked as sent', outbox.markSent));
router.post('/unsent', ...guard('send', 'Message', ids), answer('Back in the list', outbox.markUnsent));
router.post('/leave-out', ...guard('send', 'Message', ids), answer('Left out', outbox.leaveOut));
router.post('/send-again', ...guard('send', 'Message', ids), answer('Waiting to be sent', outbox.sendAgain));

const word = (f, max) => body(f).optional({ nullable: true }).isString().isLength({ max });
router.get('/settings', ...guard('update', 'MessageSettings'), answer('Settings', outbox.settingsView));
router.put('/settings', ...guard('update', 'MessageSettings', [
  body('testMode').optional().isBoolean().toBoolean(),
  word('testPhone', 30), word('testEmail', 190), word('greeting', 500), word('signature', 500),
  body('kinds').optional().isObject(),
  body('kinds.*.on').optional().isBoolean().toBoolean(),
  body('kinds.*.whatsapp').optional().isBoolean().toBoolean(),
  body('kinds.*.email').optional().isBoolean().toBoolean(),
  word('kinds.*.subject', 150), word('kinds.*.text', 1500),
  body('kinds.*.days').optional().isInt({ min: 0, max: 60 }).toInt(),
]), answer('Saved', async ({ userId, campusId, ability, ...data }) => { // eslint-disable-line no-unused-vars
  await outbox.saveSettings({ data, userId });
  return outbox.settingsView();
}));
router.post('/test-email', ...guard('update', 'MessageSettings'), answer('Test email sent', sendTestEmail));

module.exports = router;
