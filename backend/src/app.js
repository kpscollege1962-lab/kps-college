require('express-async-errors');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const errorHandler = require('./middlewares/errorHandler');
const path = require('path');

const app = express();
// Uploaded files may be read from the frontend's own address (pictures drawn into the JPG
// download, PDFs opened by the reader), so they allow other origins (they are public links anyway).
app.use(
  '/uploads',
  cors({ exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length'] }),
  (req, res, next) => { res.set('Cross-Origin-Resource-Policy', 'cross-origin'); next(); },
  express.static(path.join(__dirname, 'public/uploads')),
  (req, res) => res.status(404).end(), // a missing file: plain 404 (not the API's same-origin rules)
);

app.use(helmet());
app.use(cors());
app.use(compression());
// a scanned pile of answered papers is uploaded one student after another (step 74)
const ANSWER_SHEET = /^\/api\/v1\/campuses\/\d+\/exams\/\d+\/papers\/\d+\/answer-sheets\/\d+$/;
// whiteboard pages (pen strokes) can be larger than the usual 100 KB
const BOARD_PAGE = /^\/api\/v1\/campuses\/\d+\/lecture\/boards\/\d+\/pages\/\d+$/;
const boardJson = express.json({ limit: '10mb' });
app.use((req, res, next) => (BOARD_PAGE.test(req.path) ? boardJson(req, res, next) : next()));
// card / certificate designs and issues to many people can be larger than 100 KB
const CARDS = /^\/api\/v1\/campuses\/\d+\/cards\/(templates|issues)(\/\d+)?$/;
const cardsJson = express.json({ limit: '3mb' });
app.use((req, res, next) => (CARDS.test(req.path) ? cardsJson(req, res, next) : next()));
// a signature picture (PNG) can be larger than 100 KB
const SIGNATURE = /^\/api\/v1\/(signatures\/me|signatures\/users\/\d+|campuses\/\d+\/signatures\/stamp)\/?$/;
const signatureJson = express.json({ limit: '600kb' });
app.use((req, res, next) => (SIGNATURE.test(req.path) ? signatureJson(req, res, next) : next()));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));
// Activity log: who changed what (every add / edit / delete / sign-in); see utils/activityLog.js
app.use(require('./utils/activityLog').activityMiddleware);

const MESSAGE_SENT = /^\/api\/v1\/messages\/(sent|unsent)\/?$/;
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  // whiteboard autosave (a save a few seconds after the teacher stops writing) and checked answer
  // copies (a class's pile = an upload per student) are not counted; nor is marking a WhatsApp
  // message as sent (one click per parent, hundreds after the challans are made)
  skip: (req) => (req.method === 'PUT' && BOARD_PAGE.test(req.path)) || (req.method === 'POST' && (ANSWER_SHEET.test(req.path) || MESSAGE_SENT.test(req.path))),
});
app.use(limiter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// ── API routes ─────────────────────────────────────────────────────────────────
app.use('/api/v1', require('./routes'));

// ── Global error handler (must be last) ───────────────────────────────────────
app.use(errorHandler);

module.exports = app;
