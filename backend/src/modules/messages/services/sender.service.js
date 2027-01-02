const { Op } = require('sequelize');
const { Message, MessageSetting } = require('../../../models');
const ApiError = require('../../../utils/ApiError');
const { localToday } = require('../../rota/utils/localDate');
const { sendEmail, isConfigured } = require('../../../services/email/emailService');
const outbox = require('./outbox.service');

// Sends the waiting EMAILS and prepares the morning reminders (fee, library). Runs inside the
// server (started in server.js): no second program to start. WhatsApp messages are not sent here:
// the office opens them in WhatsApp.

const EVERY = 15000; // look for waiting emails every 15 seconds
const AT_ONCE = 20; // emails per look
const MAX_TRIES = 3;
const MORNING = 9; // reminders are prepared from 9 o'clock

const mail = { pausedUntil: 0, error: null, errorAt: null, lastSentAt: null };
const emailState = () => ({
  ready: isConfigured(), account: isConfigured() ? process.env.SMTP_USER : null,
  error: mail.error, errorAt: mail.errorAt, lastSentAt: mail.lastSentAt,
});

// What the mail server said, in plain words.
const plain = (err) => {
  const text = `${err?.code ?? ''} ${err?.responseCode ?? ''} ${err?.response ?? err?.message ?? ''}`;
  if (err?.code === 'EAUTH' || /\b(535|534)\b/.test(text)) return { all: true, text: 'The mail account refused the user name or password (SMTP_USER / SMTP_PASS in backend/.env). For Gmail use an "app password".' };
  if (/quota|limit exceeded|sending limit|too many/i.test(text)) return { all: true, wait: 60, text: 'The mail account has reached its sending limit. Sending goes on by itself later.' };
  if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ECONNREFUSED', 'ENOTFOUND', 'ECONNRESET', 'ETLS'].includes(err?.code)) return { all: true, text: 'No connection to the mail server. Is the internet working?' };
  if (Number(err?.responseCode) >= 500 || err?.code === 'EENVELOPE') return { all: false, final: true, text: 'The email address was refused: it may not exist.' };
  return { all: false, text: String(err?.message ?? 'Unknown problem').slice(0, 200) };
};

const partsOf = (text) => text.split(/\n{2,}/).map((p) => p.split('\n'));

const deliver = async (row, settings) => {
  const common = await outbox.commonOf(row.campus_id);
  const to = settings.testMode ? settings.testEmail : row.address;
  await sendEmail({
    to,
    subject: settings.testMode ? `[TEST] ${row.subject}` : row.subject,
    template: 'message',
    context: {
      appName: common.school, tagline: common.campus || ' ',
      parts: partsOf(outbox.wrap(settings, common, [row.body])),
      testFor: settings.testMode ? `${row.to_name ?? ''} (${row.address})` : null,
    },
  });
  return to;
};

const sendWaiting = async () => {
  if (!isConfigured() || Date.now() < mail.pausedUntil) return;
  const settings = await outbox.readSettings();
  if (settings.testMode && !settings.testEmail) return; // nowhere to send a test
  const today = localToday();
  const rows = await Message.findAll({
    where: { channel: 'email', status: 'waiting', is_test: settings.testMode, [Op.or]: [{ not_before: null }, { not_before: { [Op.lte]: today } }] },
    order: [['id', 'ASC']], limit: AT_ONCE,
  });
  for (const row of rows) {
    // taken by this program only (a second one running at the same time finds it gone)
    const [mine] = await Message.update({ status: 'sending' }, { where: { id: row.id, status: 'waiting' } });
    if (!mine) continue;
    try {
      const to = await deliver(row, settings);
      await Message.update({ status: 'sent', sent_at: new Date(), sent_to: to, note: null, tries: row.tries + 1 }, { where: { id: row.id } });
      Object.assign(mail, { error: null, errorAt: null, lastSentAt: new Date() });
    } catch (err) {
      const why = plain(err);
      if (why.all) { // not this message's fault: it waits, and so does everything else
        await Message.update({ status: 'waiting' }, { where: { id: row.id } });
        Object.assign(mail, { error: why.text, errorAt: new Date(), pausedUntil: Date.now() + (why.wait ?? 5) * 60000 });
        console.error(`[messages] email stopped: ${why.text}`);
        return;
      }
      const tries = row.tries + 1;
      await Message.update({ status: why.final || tries >= MAX_TRIES ? 'failed' : 'waiting', tries, note: why.text }, { where: { id: row.id } });
    }
  }
};

// One email at once (forgot password, the test button): not kept in the messages, its text may
// hold a secret link.
const sendNow = async ({ to, subject, template, context }) => {
  if (!isConfigured()) throw new ApiError(409, 'Email is not set up on the server yet (SMTP_USER and SMTP_PASS in backend/.env)');
  try {
    await sendEmail({ to, subject, template, context });
    Object.assign(mail, { error: null, errorAt: null, lastSentAt: new Date(), pausedUntil: 0 });
  } catch (err) {
    const why = plain(err);
    if (why.all) Object.assign(mail, { error: why.text, errorAt: new Date() });
    throw new ApiError(502, why.text);
  }
};
const sendTestEmail = async ({ campusId }) => {
  const settings = await outbox.readSettings();
  if (!settings.testEmail) throw new ApiError(422, 'Write the test email address first and save');
  const common = await outbox.commonOf(campusId);
  await sendNow({
    to: settings.testEmail, subject: 'Test email', template: 'message',
    context: { appName: common.school, tagline: common.campus || ' ', parts: partsOf(outbox.wrap(settings, common, ['This is a test. Emails from the school software work.'])) },
  });
  return { to: settings.testEmail };
};

// Once a day, from 9 o'clock: fee reminders and late library books.
const dailyReminders = async (now = new Date()) => {
  if (now.getHours() < MORNING) return;
  const today = localToday(now);
  const row = await MessageSetting.findByPk('daily');
  if (row?.value?.day === today) return;
  if (row) {
    // two programs at once: only the one whose update finds yesterday's value goes on
    const [mine] = await MessageSetting.update({ value: { day: today } }, { where: { name: 'daily', value: row.getDataValue('value') } });
    if (!mine) return;
  } else {
    try { await MessageSetting.create({ name: 'daily', value: { day: today } }); } catch { return; }
  }
  const events = require('./events.service');
  for (const job of ['feeDue', 'feeOverdue', 'libraryOverdue']) {
    try { await events[job](); } catch (err) { console.error(`[messages] ${job}: ${err.message}`); }
  }
};

let busy = false;
const tick = async () => {
  if (busy) return;
  busy = true;
  try {
    if (!(await outbox.isReady())) return;
    await dailyReminders();
    await outbox.tidy(true);
    await sendWaiting();
  } catch (err) {
    console.error(`[messages] ${err.message}`);
  } finally {
    busy = false;
  }
};

const startMessages = () => {
  const timer = setInterval(tick, EVERY);
  timer.unref();
  return timer;
};

module.exports = { startMessages, tick, emailState, sendNow, sendTestEmail, dailyReminders };
