const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { moneyActor } = require('../../../utils/moneyActor');
const { recordPayment, recordPayments } = require('../services/feePayments.service');

const common = async (req, d) => ({
  campusId: parseInt(req.params.campusId),
  paymentDate: d.paymentDate ? String(d.paymentDate).slice(0, 10) : null,
  method: d.method || 'cash',
  referenceNo: d.referenceNo,
  receivedBy: req.user.id,
  notes: d.notes,
  accountId: d.accountId ? Number(d.accountId) : undefined,
  actor: await moneyActor(req),
});

const createCtrl = async (req, res) => {
  const d = matchedData(req, { locations: ['body'] });
  const result = await recordPayment({ ...(await common(req, d)), challanId: parseInt(req.params.challanId), amount: d.amount, part: d.part || null });
  res.status(201).json(ApiResponse.success('Payment received', result));
};

// several challans at once: all saved or none
const batchCtrl = async (req, res) => {
  const d = matchedData(req, { locations: ['body'] });
  const result = await recordPayments({ ...(await common(req, d)), items: d.items });
  res.status(201).json(ApiResponse.success(`${result.results.length} payment(s) received`, result));
};

module.exports = { create: createCtrl, batch: batchCtrl };
