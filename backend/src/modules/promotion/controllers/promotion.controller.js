const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const ApiError = require('../../../utils/ApiError');
const svc = require('../services/promotion.service');

const preview = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { sessionId, examId, percent } = matchedData(req, { locations: ['query'] });
  const data = await svc.preview(campusId, { sessionId, examId: examId || null, percent: percent ?? null });
  res.json(ApiResponse.success('Promotion', data));
};

const promote = async (req, res) => {
  const { campusId } = matchedData(req, { locations: ['params'] });
  const { sessionId, examId, percent } = matchedData(req, { locations: ['body'] });
  const result = await svc.promote(campusId, { sessionId, examId, percent }, req.user.id);
  res.json(ApiResponse.success('Students promoted', result));
};

const moveUp = async (req, res) => {
  const { campusId, promotionId } = matchedData(req, { locations: ['params'] });
  const b = matchedData(req, { locations: ['body'] });
  if (!b.passOut && !b.classGroupId) throw new ApiError(422, 'Choose the class');
  const result = await svc.moveUp(campusId, promotionId, b, req.user.id);
  res.json(ApiResponse.success('Class changed', result));
};

module.exports = { preview, promote, moveUp };
