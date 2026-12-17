const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const notices = require('../services/notices.service');
const reqs = require('../services/studentRequests.service');
const { isGlobalUser } = require('../../../utils/globalRole');

const campusOf = (req) => parseInt(req.params.campusId);
const ok = (res, message, data, status = 200) => res.status(status).json(ApiResponse.success(message, data));
const b = (req) => matchedData(req, { locations: ['body'] });
const p = (req) => matchedData(req, { locations: ['params'] });
const q = (req) => matchedData(req, { locations: ['query'] });

module.exports = {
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
  cancelMine: async (req, res) => ok(res, 'Request cancelled', { request: await reqs.cancelMyRequest(req.user.id, p(req).requestId) }),
};
