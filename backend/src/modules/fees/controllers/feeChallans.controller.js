const { moneyActor } = require('../../../utils/moneyActor');
const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { listChallans, getChallanById, generateChallans, cancelChallan } = require('../services/feeChallans.service');
const { campusOfChallan } = require('../utils/movedOn');
const { setFamilyChallans, familyAccount, payFamily } = require('../services/families.service');

const generateCtrl = async (req, res) => {
  const campusId = parseInt(req.params.campusId);
  const { sessionId, month, year, classGroupId, sectionId, enrollmentId, siblings, familyBasis, classGroupIds, feeHeadIds, bankAccountIds, separate } = matchedData(req, { locations: ['body'] });
  const result = await generateChallans({
    campusId,
    sessionId: parseInt(sessionId),
    month: parseInt(month),
    year: parseInt(year),
    classGroupId: classGroupId ? parseInt(classGroupId) : undefined,
    sectionId: sectionId ? parseInt(sectionId) : undefined,
    enrollmentId: enrollmentId ? parseInt(enrollmentId) : undefined,
    classGroupIds, feeHeadIds, bankAccountIds, separate: separate !== false,
  });
  // Siblings on one family challan, or separate ones (the whole month of the campus).
  if (siblings) {
    result.siblings = await setFamilyChallans({ campusId, sessionId: parseInt(sessionId), month: parseInt(month), year: parseInt(year), mode: siblings, basis: familyBasis ?? 'father' });
  }
  res.status(201).json(ApiResponse.success('Fee challans generated', result));
};

const listCtrl = async (req, res) => {
  const campusId = parseInt(req.params.campusId);
  const { sessionId, classGroupId, sectionId, enrollmentId, status, month, year, search, familyNo, group, enrollmentIds, collect, page, limit } = matchedData(req, { locations: ['query'] });
  const result = await listChallans({
    familyNo, group, collect: collect === true,
    enrollmentIds: enrollmentIds ? String(enrollmentIds).split(',').map(Number) : undefined,
    campusId,
    sessionId: parseInt(sessionId),
    classGroupId: classGroupId ? parseInt(classGroupId) : undefined,
    sectionId: sectionId ? parseInt(sectionId) : undefined,
    enrollmentId: enrollmentId ? parseInt(enrollmentId) : undefined,
    status, search,
    month: month ? parseInt(month) : undefined,
    year: year ? parseInt(year) : undefined,
    page: page ? parseInt(page) : 1,
    limit: limit ? parseInt(limit) : 20,
  });
  res.json(ApiResponse.success('Fee challans fetched', result));
};

const getOneCtrl = async (req, res) => {
  const campusId = parseInt(req.params.campusId);
  const challanId = parseInt(req.params.challanId);
  const challan = await getChallanById(challanId, campusId);
  res.json(ApiResponse.success('Fee challan fetched', { challan }));
};

const cancelCtrl = async (req, res) => {
  const campusId = parseInt(req.params.campusId);
  const challanId = parseInt(req.params.challanId);
  const challan = await cancelChallan(challanId, await campusOfChallan(challanId, campusId));
  res.json(ApiResponse.success('Fee challan cancelled', { challan }));
};

const familyModeCtrl = async (req, res) => {
  const d = matchedData(req, { locations: ['body'] });
  const result = await setFamilyChallans({ campusId: parseInt(req.params.campusId), ...d });
  res.json(ApiResponse.success(d.mode === 'family' ? 'Siblings put on family challans' : 'Separate challans', result));
};
const familyCtrl = async (req, res) => {
  const d = matchedData(req);
  res.json(ApiResponse.success('Family challan', await familyAccount({ campusId: parseInt(req.params.campusId), sessionId: d.sessionId, familyNo: d.familyNo, group: d.group })));
};
const familyPayCtrl = async (req, res) => {
  const d = matchedData(req);
  const result = await payFamily({ campusId: parseInt(req.params.campusId), ...d, receivedBy: req.user.id, actor: await moneyActor(req) });
  res.status(201).json(ApiResponse.success('Family payment received', result));
};

module.exports = {
  familyMode: familyModeCtrl, family: familyCtrl, familyPay: familyPayCtrl, generate: generateCtrl, list: listCtrl, getOne: getOneCtrl, cancel: cancelCtrl };