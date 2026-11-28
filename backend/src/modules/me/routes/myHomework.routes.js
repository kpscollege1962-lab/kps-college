const { Router } = require('express');
const { query, param } = require('express-validator');
const authenticate = require('../../../middlewares/authenticate');
const validate = require('../../../middlewares/validate');
const upload = require('../../../middlewares/upload');
const ctrl = require('../controllers/myHomework.controller');

// Mounted at /me/homework. Identity is the access control: the student's class and section come
// from their own active enrollment (req.user.id), never from the request.
const router = Router();

router.get('/',
  authenticate,
  query('view').optional().isIn(['all', 'todo']),
  query('from').optional({ values: 'falsy' }).isISO8601(),
  query('to').optional({ values: 'falsy' }).isISO8601(),
  query('subjectId').optional({ values: 'falsy' }).isInt({ min: 1 }).toInt(),
  validate,
  ctrl.list);

router.get('/summary', authenticate, ctrl.summary);

router.post('/:homeworkId/submission',
  authenticate,
  param('homeworkId').isInt({ min: 1 }).toInt(),
  validate,
  upload.single('file'),
  ctrl.submit);

router.delete('/:homeworkId/submission',
  authenticate,
  param('homeworkId').isInt({ min: 1 }).toInt(),
  validate,
  ctrl.withdraw);

module.exports = router;
