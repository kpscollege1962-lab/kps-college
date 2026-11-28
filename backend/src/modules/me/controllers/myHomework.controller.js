const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const {
  listMyHomework, myHomeworkSummary, submitMyHomework, withdrawMySubmission,
} = require('../../homework/services/studentHomework.service');

const list = async (req, res) => {
  const q = matchedData(req, { locations: ['query'] });
  const data = await listMyHomework(req.user.id, q);
  res.json(ApiResponse.success('Homework fetched', data));
};

const summary = async (req, res) => {
  res.json(ApiResponse.success('Homework summary', { summary: await myHomeworkSummary(req.user.id) }));
};

const submit = async (req, res) => {
  const item = await submitMyHomework(req.user.id, Number(req.params.homeworkId), req.file);
  res.status(201).json(ApiResponse.success('Homework handed in', { item }));
};

const withdraw = async (req, res) => {
  const item = await withdrawMySubmission(req.user.id, Number(req.params.homeworkId));
  res.json(ApiResponse.success('Hand-in taken back', { item }));
};

module.exports = { list, summary, submit, withdraw };
