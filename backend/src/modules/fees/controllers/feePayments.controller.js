const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { recordPayment } = require('../services/feePayments.service');

const createCtrl = async (req, res) => {
  const campusId = parseInt(req.params.campusId);
  const challanId = parseInt(req.params.challanId);
  const { amount, paymentDate, method, referenceNo, notes, accountId } = matchedData(req, { locations: ['body'] });
  const result = await recordPayment({
    challanId,
    campusId,
    amount,
    paymentDate: paymentDate ? String(paymentDate).slice(0, 10) : null,
    method: method || 'cash',
    referenceNo,
    receivedBy: req.user.id,
    notes,
    accountId: accountId ? Number(accountId) : undefined,
  });
  res.status(201).json(ApiResponse.success('Payment received', result));
};

module.exports = { create: createCtrl };
