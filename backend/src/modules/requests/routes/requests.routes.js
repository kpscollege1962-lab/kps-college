const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const upload = require('../../../middlewares/upload');
const v = require('../validators/requests.validator');
const c = require('../controllers/requests.controller');

const guard = (action, subject, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, subject)];

// Mounted at /campuses/:campusId/notices (office)
const noticesRouter = Router({ mergeParams: true });
noticesRouter.get('/', ...guard('read', 'Notice'), c.notices);
noticesRouter.post('/', ...guard('create', 'Notice', v.createNotice), c.createNotice);
noticesRouter.patch('/:noticeId', ...guard('update', 'Notice', v.updateNotice), c.updateNotice);
noticesRouter.delete('/:noticeId', ...guard('delete', 'Notice', v.noticeId), c.deleteNotice);

// Mounted at /campuses/:campusId/student-requests (office)
const requestsRouter = Router({ mergeParams: true });
requestsRouter.get('/', ...guard('read', 'StudentRequest', v.list), c.requests);
requestsRouter.patch('/:requestId', ...guard('update', 'StudentRequest', v.answer), c.answer);

// Mounted at /me (the signed-in person; identity = access control)
const meRouter = Router();
meRouter.get('/notices', authenticate, c.myNotices);
meRouter.get('/requests', authenticate, c.myRequests);
meRouter.post('/requests', authenticate, upload.single('attachment'), ...v.createMine, validate, c.createMine);
meRouter.post('/requests/:requestId/cancel', authenticate, ...v.requestId, validate, c.cancelMine);
// my own to-do list (private: always the signed-in account's)
meRouter.get('/todos', authenticate, c.todos);
meRouter.post('/todos', authenticate, ...v.createTodo, validate, c.createTodo);
meRouter.patch('/todos/:todoId', authenticate, ...v.updateTodo, validate, c.updateTodo);
meRouter.delete('/todos/:todoId', authenticate, ...v.todoId, validate, c.deleteTodo);

// Mounted at /campuses/:campusId/announcements (office): ONE place to announce (portal + website)
const announcementsRouter = Router({ mergeParams: true });
announcementsRouter.get('/', ...guard('read', 'Notice'), c.announcements);
announcementsRouter.post('/', ...guard('create', 'Notice', v.createAnnouncement), c.createAnnouncement);
announcementsRouter.patch('/:key', ...guard('update', 'Notice', v.updateAnnouncement), c.updateAnnouncement);
announcementsRouter.delete('/:key', ...guard('delete', 'Notice', v.announcementKey), c.deleteAnnouncement);

module.exports = { noticesRouter, announcementsRouter, requestsRouter, meRouter };
