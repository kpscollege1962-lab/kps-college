const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const notices = require('../services/notices.service');
const announcements = require('../services/announcements.service');
const reqs = require('../services/studentRequests.service');
const todos = require('../services/todos.service');
const { isGlobalUser } = require('../../../utils/globalRole');

const campusOf = (req) => parseInt(req.params.campusId);
const ok = (res, message, data, status = 200) => res.status(status).json(ApiResponse.success(message, data));
const b = (req) => matchedData(req, { locations: ['body'] });
const p = (req) => matchedData(req, { locations: ['params'] });
const q = (req) => matchedData(req, { locations: ['query'] });

// who may also use the public website part of an announcement (Super Admin / School Admin)
const rights = async (req) => ({ canShare: await isGlobalUser(req.user.id), canWebsite: req.ability.can('create', 'WebsiteAnnouncement') });

module.exports = {
  // one place to announce: portal part and / or website part
  announcements: async (req, res) => ok(res, 'Announcements', await announcements.listAnnouncements({ campusId: campusOf(req), canWebsite: (await rights(req)).canWebsite })),
  createAnnouncement: async (req, res) => ok(res, 'Announcement posted', { announcement: await announcements.saveAnnouncement({
    campusId: campusOf(req), data: b(req), userId: req.user.id, ...(await rights(req)) }) }, 201),
  updateAnnouncement: async (req, res) => ok(res, 'Announcement saved', { announcement: await announcements.saveAnnouncement({
    campusId: campusOf(req), key: p(req).key, data: b(req), userId: req.user.id, ...(await rights(req)) }) }),
  deleteAnnouncement: async (req, res) => ok(res, 'Announcement removed', await announcements.deleteAnnouncement({
    campusId: campusOf(req), key: p(req).key, ...(await rights(req)) })),
  // office: notices of the campus (+ those for all campuses)
  notices: async (req, res) => ok(res, 'Notices', await notices.listNotices({ campusId: campusOf(req) })),
  createNotice: async (req, res) => ok(res, 'Notice posted', { notice: await notices.createNotice({
    campusId: campusOf(req), data: b(req), userId: req.user.id, canShare: await isGlobalUser(req.user.id) }) }, 201),
  updateNotice: async (req, res) => ok(res, 'Notice saved', { notice: await notices.updateNotice({
    campusId: campusOf(req), id: p(req).noticeId, data: b(req), userId: req.user.id, canShare: await isGlobalUser(req.user.id) }) }),
  deleteNotice: async (req, res) => ok(res, 'Notice removed', await notices.deleteNotice({
    campusId: campusOf(req), id: p(req).noticeId, canShare: await isGlobalUser(req.user.id) })),
  // office: students' requests
  requests: async (req, res) => ok(res, 'Requests', await reqs.listRequests({ campusId: campusOf(req), ...q(req) })),
  answer: async (req, res) => {
    const d = matchedData(req, { locations: ['params', 'body'] });
    ok(res, 'Request answered', { request: await reqs.answerRequest({ campusId: campusOf(req), id: d.requestId, status: d.status, reply: d.reply, userId: req.user.id }) });
  },
  // the signed-in person
  myNotices: async (req, res) => ok(res, 'Notices', await notices.myNotices(req.user.id)),
  myRequests: async (req, res) => ok(res, 'My requests', await reqs.myRequests(req.user.id)),
  createMine: async (req, res) => ok(res, 'Request sent', { request: await reqs.createMyRequest(req.user.id, b(req), req.file) }, 201),
  // my own to-do list
  todos: async (req, res) => ok(res, 'To do', await todos.listTodos(req.user.id)),
  createTodo: async (req, res) => ok(res, 'Task added', { todo: await todos.createTodo(req.user.id, b(req)) }, 201),
  updateTodo: async (req, res) => ok(res, 'Task saved', { todo: await todos.updateTodo(req.user.id, p(req).todoId, b(req)) }),
  deleteTodo: async (req, res) => ok(res, 'Task removed', await todos.deleteTodo(req.user.id, p(req).todoId)),
  cancelMine: async (req, res) => ok(res, 'Request cancelled', { request: await reqs.cancelMyRequest(req.user.id, p(req).requestId) }),
};
