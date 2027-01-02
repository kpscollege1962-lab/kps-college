const { body, param, query } = require('express-validator');

const id = (n) => param(n).isInt({ min: 1 }).toInt();
const qint = (n) => query(n).isInt({ min: 1 }).toInt();
const subjLevel = (where) => [where('subjectId').isInt({ min: 1 }).toInt(), where('level').isInt({ min: 0 }).toInt()];
const TYPES = ['mcq', 'true_false', 'fill_blank', 'matching', 'short', 'long'];
const FILTER_TYPES = [...TYPES, 'objective'];

module.exports = {
  chapters: [...subjLevel(query), query('includeInactive').optional().isBoolean().toBoolean()],
  addChapters: [
    ...subjLevel(body),
    body('titles').isArray({ min: 1, max: 60 }).withMessage('Enter at least one chapter'),
    body('titles.*').isString().trim().isLength({ min: 1, max: 200 }),
    body('topics').optional({ nullable: true }).isString().isLength({ max: 4000 }),
  ],
  updateChapter: [
    id('chapterId'),
    body('number').optional().isInt({ min: 1, max: 999 }).toInt(),
    body('title').optional().isString().trim().isLength({ min: 1, max: 200 }),
    body('topics').optional({ nullable: true }).isString().isLength({ max: 4000 }),
    body('isActive').optional().isBoolean().toBoolean(),
  ],
  chapterId: [id('chapterId')],
  examId: [id('examId')],
  saveSyllabus: [
    id('examId'), id('paperId'),
    body('chapterIds').optional().isArray({ max: 80 }), body('chapterIds.*').isInt({ min: 1 }).toInt(),
    body('details').optional({ nullable: true }).isString().isLength({ max: 4000 }),
    body('submit').optional().isBoolean().toBoolean(),
  ],
  review: [body('approve').isBoolean().toBoolean(), body('note').optional({ nullable: true }).isString().isLength({ max: 255 })],
  reviewSyllabus: [id('examId'), id('paperId')],
  questions: [
    ...subjLevel(query),
    query('chapterId').optional({ values: 'falsy' }).custom((v) => v === 'none' || /^\d+$/.test(String(v))),
    query('type').optional({ values: 'falsy' }).isIn(FILTER_TYPES),
    query('difficulty').optional({ values: 'falsy' }).isIn(['easy', 'medium', 'hard']),
    query('source').optional({ values: 'falsy' }).isIn(['slo', 'exercise', 'none']),
    query('q').optional({ values: 'falsy' }).isString().isLength({ max: 100 }),
    query('includeInactive').optional().isBoolean().toBoolean(),
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 200 }).toInt(),
  ],
  // multipart: values arrive as strings; the service checks the shape.
  question: [
    body('type').optional().isIn(TYPES),
    body('text').optional().isString().isLength({ max: 5000 }),
    body('answer').optional({ nullable: true }).isString().isLength({ max: 5000 }),
    body('marks').optional().isFloat({ min: 0.25, max: 100 }),
    body('difficulty').optional().isIn(['easy', 'medium', 'hard']),
    body('source').optional().isIn(['slo', 'exercise']).withMessage('SLO-based or exercise?'),
    body('sourceRef').optional({ nullable: true }).isString().isLength({ max: 200 }),
    body('subjectId').optional().isInt({ min: 1 }),
    body('level').optional().isInt({ min: 0 }),
    body('chapterId').optional({ values: 'falsy' }).isInt({ min: 1 }),
    body('correctOption').optional({ values: 'null' }),
    body('options').optional(),
    body('removeImage').optional(),
    body('isActive').optional(),
  ],
  createQuestion: [body('source').isIn(['slo', 'exercise']).withMessage('Say first: SLO-based question or exercise question'), body('type').isIn(TYPES).withMessage('Choose the question type'), body('text').isString().trim().notEmpty().withMessage('Write the question'), body('subjectId').isInt({ min: 1 }), body('level').isInt({ min: 0 })],
  questionId: [id('questionId')],
  createQP: [id('examId'), id('paperId'), body('setLabel').optional({ nullable: true }).isString().isLength({ max: 20 })],
  qpId: [id('qpId')],
  saveQP: [
    id('qpId'),
    body('setLabel').optional().isString().isLength({ max: 20 }),
    body('instructions').optional({ nullable: true }).isString().isLength({ max: 2000 }),
    body('layout').optional().isIn(['together', 'separate']),
    // a paper answered on the paper: size of the letters (null = by the class), room per question
    body('textSize').optional({ nullable: true }).isIn(['normal', 'large', 'xlarge', null]),
    body('sections').isArray({ max: 12 }),
    body('sections.*.questions').isArray({ max: 100 }),
    body('sections.*.questions.*.questionId').isInt({ min: 1 }),
    body('sections.*.questions.*.marks').optional({ values: 'falsy' }).isFloat({ min: 0.25, max: 100 }), // empty = the question's own marks
  ],
  // step 74: papers answered on the question paper, printed copies with serial numbers
  answerOnPaper: [
    id('examId'), body('items').isArray({ min: 1, max: 500 }),
    body('items.*.paperId').isInt({ min: 1 }).toInt(), body('items.*.on').isBoolean().toBoolean(),
  ],
  makeCopies: [
    id('qpId'),
    body('count').isInt({ min: 1, max: 300 }).withMessage('1 to 300 copies at a time').toInt(),
    body('pages').isInt({ min: 1, max: 60 }).withMessage('A paper has 1 to 60 pages').toInt(),
  ],
  reprintCopies: [
    id('qpId'), body('copyIds').isArray({ min: 1, max: 1000 }), body('copyIds.*').isInt({ min: 1 }).toInt(),
    body('pages').isInt({ min: 1, max: 60 }).toInt(),
  ],
  suggest: [
    id('qpId'),
    body('type').optional({ values: 'falsy' }).isIn(FILTER_TYPES),
    body('count').optional().isInt({ min: 1, max: 50 }).toInt(),
    body('chapterIds').optional().isArray(), body('chapterIds.*').isInt({ min: 1 }).toInt(),
    body('difficulty').optional({ values: 'falsy' }).isIn(['easy', 'medium', 'hard']),
    body('source').optional({ values: 'falsy' }).isIn(['slo', 'exercise', 'none']),
    body('excludeIds').optional().isArray(), body('excludeIds.*').isInt({ min: 1 }).toInt(),
  ],
  qint,
};
