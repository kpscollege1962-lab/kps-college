const nodemailer = require('nodemailer');
const hbs = require('nodemailer-express-handlebars').default;
const path = require('path');
const appConfig = require('../../config/app');

const TEMPLATES_DIR = path.join(__dirname, '../../templates/email');

// ── Transporter ───────────────────────────────────────────────────────────────

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  // a mail server that does not answer must not hold everything up
  connectionTimeout: 20000,
  greetingTimeout: 20000,
  socketTimeout: 60000,
});

// ── Handlebars compile plugin ─────────────────────────────────────────────────

transporter.use(
  'compile',
  hbs({
    viewEngine: {
      extname: '.hbs',
      partialsDir: path.join(TEMPLATES_DIR, 'partials'),
      layoutsDir: path.join(TEMPLATES_DIR, 'layouts'),
      defaultLayout: 'base',
      helpers: {
        currentYear: () => new Date().getFullYear(),
      },
    },
    viewPath: path.join(TEMPLATES_DIR, 'transactional'),
    extName: '.hbs',
  })
);

// ── Public API ────────────────────────────────────────────────────────────────

// The mail account is filled in (SMTP_USER and SMTP_PASS in backend/.env). Without it nothing is sent.
const isConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

const sendEmail = ({ to, subject, template, context }) => {
  const appName = context?.appName ?? appConfig.name;
  return transporter.sendMail({
    from: { name: appName, address: process.env.SMTP_FROM || process.env.SMTP_USER },
    to,
    subject,
    template,
    context: { ...context, appName },
  });
};

module.exports = { sendEmail, isConfigured };
