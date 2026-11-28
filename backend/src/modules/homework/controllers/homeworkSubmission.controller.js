const ApiResponse = require('../../../utils/ApiResponse');
const { listSubmissionsForHomework, markSubmissionDone } = require('../services/homeworkSubmission.service');
const { submitMyHomework } = require('../services/studentHomework.service');
const { Staff } = require('../../../models');

// Who is reviewing: the teacher's staff id; Super Admin (manage all) may review any homework.
const actorFor = async (req) => {
  const staff = await Staff.findOne({ where: { user_id: req.user.id }, attributes: ['id'] });
  return { staffId: staff?.id ?? null, isAdmin: req.ability.can('manage', 'all') };
};

const listCtrl = async (req, res) => {
  const data = await listSubmissionsForHomework(parseInt(req.params.homeworkId), parseInt(req.params.campusId), await actorFor(req));
  res.json(ApiResponse.success('Submissions fetched', data));
};

// Older route kept for compatibility: the same checks as POST /me/homework/:id/submission
// (own class and section only, homework only, not once checked).
const submitCtrl = async (req, res) => {
  const item = await submitMyHomework(req.user.id, parseInt(req.params.homeworkId), req.file);
  res.status(201).json(ApiResponse.success('Homework handed in', { item }));
};

const markDoneCtrl = async (req, res) => {
  const done = req.body?.done !== false;
  const submission = await markSubmissionDone(parseInt(req.params.submissionId), parseInt(req.params.campusId), await actorFor(req), done);
  res.json(ApiResponse.success(done ? 'Marked as checked' : 'Check removed', { submission }));
};

module.exports = { list: listCtrl, submit: submitCtrl, markDone: markDoneCtrl };
