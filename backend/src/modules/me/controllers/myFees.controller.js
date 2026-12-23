const ApiResponse = require('../../../utils/ApiResponse');
const { listMyFeeChallans, myFeeCard } = require('../services/myFees.service');

// ── GET /me/fee-challans ────────────────────────────────────────────────────────
const listCtrl = async (req, res) => {
  const result = await listMyFeeChallans(req.user.id);
  res.json(ApiResponse.success('Fee challans fetched', result));
};

// ── GET /me/fee-challans/fee-card ───────────────────────────────────────────────
const feeCardCtrl = async (req, res) => {
  res.json(ApiResponse.success('Fee card', await myFeeCard(req.user.id)));
};

module.exports = { list: listCtrl, feeCard: feeCardCtrl };