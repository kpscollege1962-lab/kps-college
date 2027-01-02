const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { readFeeSettings, saveFeeSettings } = require('../services/feeSettings.service');
const {
  listConcessions, createConcession, updateConcession, siblingsForConcession, temporaryRoom,
} = require('../services/concessions.service');
const { searchStudents, studentAccount } = require('../services/feeCollection.service');
const { defaulters, collection, monthSummary } = require('../services/feeReports.service');
const { feeCards } = require('../services/feeCards.service');
const { waiveFine, getChallanDetail } = require('../services/feeChallans.service');
const { voidPayment } = require('../services/feePayments.service');

const { campusOfChallan } = require('../utils/movedOn');

const campusOf = (req) => parseInt(req.params.campusId);
// the campus of a challan (an old due of a student who moved here belongs to the old campus)
const homeOf = (req) => campusOfChallan(parseInt(req.params.challanId), campusOf(req));

const { siblingsOf, setFamilyCode, makeFamilyChallan, leaveFamilyChallan } = require('../services/families.service');
const { Enrollment } = require('../../../models');
const ApiError = require('../../../utils/ApiError');

module.exports = {
  siblings: async (req, res) => {
    const q = matchedData(req);
    res.json(ApiResponse.success('Siblings', await siblingsOf({ campusId: campusOf(req), sessionId: q.sessionId, enrollmentId: q.enrollmentId, basis: q.basis })));
  },
  makeFamilyChallan: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Family challan made', await makeFamilyChallan({ campusId: campusOf(req), sessionId: d.sessionId, enrollmentId: d.enrollmentId, basis: d.basis })));
  },
  leaveFamilyChallan: async (req, res) => {
    const d = matchedData(req);
    res.json(ApiResponse.success('Taken off the family challan', await leaveFamilyChallan({ campusId: campusOf(req), sessionId: d.sessionId, enrollmentId: d.enrollmentId })));
  },
  setFamily: async (req, res) => {
    const d = matchedData(req);
    const me = await Enrollment.findOne({ where: { id: d.enrollmentId, campus_id: campusOf(req) } });
    if (!me) throw new ApiError(404, 'Student not found');
    let withStudentId = null;
    if (d.mode === 'join') {
      // the brother / sister may be at either campus (same session)
      const other = d.withEnrollmentId && await Enrollment.findOne({ where: { id: d.withEnrollmentId, session_id: me.session_id } });
      if (!other) throw new ApiError(422, 'Choose the brother / sister to join');
      withStudentId = other.student_id;
    }
    res.json(ApiResponse.success('Family saved', await setFamilyCode({ studentId: me.student_id, mode: d.mode, withStudentId })));
  },
  getSettings: async (req, res) => {
    res.json(ApiResponse.success('Fee settings', { settings: await readFeeSettings(campusOf(req)) }));
  },
  saveSettings: async (req, res) => {
    const settings = await saveFeeSettings(campusOf(req), matchedData(req, { locations: ['body'] }));
    res.json(ApiResponse.success('Fee settings saved', { settings }));
  },

  listConcessions: async (req, res) => {
    const { sessionId, enrollmentId, activeOnly } = matchedData(req, { locations: ['query'] });
    const concessions = await listConcessions({ campusId: campusOf(req), sessionId, enrollmentId, activeOnly });
    res.json(ApiResponse.success('Concessions', { concessions }));
  },
  createConcession: async (req, res) => {
    const data = matchedData(req, { locations: ['body'] });
    // { concession, challans: { changed, kept } } = the open challans whose payable amount changed
    res.status(201).json(ApiResponse.success('Concession saved', await createConcession({ campusId: campusOf(req), ...data, userId: req.user.id })));
  },
  concessionSiblings: async (req, res) => {
    const { sessionId } = matchedData(req, { locations: ['query'] });
    const { enrollmentId } = matchedData(req, { locations: ['params'] });
    res.json(ApiResponse.success('Sibling check', { check: await siblingsForConcession({ campusId: campusOf(req), sessionId, enrollmentId }) }));
  },
  concessionRoom: async (req, res) => {
    const { sessionId, concessionId } = matchedData(req, { locations: ['query'] });
    const { enrollmentId } = matchedData(req, { locations: ['params'] });
    res.json(ApiResponse.success('This month', await temporaryRoom({ campusId: campusOf(req), sessionId, enrollmentId, concessionId })));
  },
  updateConcession: async (req, res) => {
    const { concessionId } = matchedData(req, { locations: ['params'] });
    const data = matchedData(req, { locations: ['body'] });
    res.json(ApiResponse.success('Concession updated', await updateConcession({ campusId: campusOf(req), concessionId, data, userId: req.user.id })));
  },

  searchStudents: async (req, res) => {
    const { sessionId, q, allCampuses } = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Students', await searchStudents({ campusId: campusOf(req), sessionId, q, allCampuses })));
  },
  studentAccount: async (req, res) => {
    const { sessionId } = matchedData(req, { locations: ['query'] });
    const { enrollmentId } = matchedData(req, { locations: ['params'] });
    res.json(ApiResponse.success('Student fee account', await studentAccount({ campusId: campusOf(req), sessionId, enrollmentId })));
  },

  // fee cards (Cards & certificates → Printouts → Fee card design)
  feeCards: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Fee cards', await feeCards({ campusId: campusOf(req), ...q })));
  },
  defaulters: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Defaulters', await defaulters({ campusId: campusOf(req), ...q })));
  },
  collection: async (req, res) => {
    const { from, to } = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Collection', await collection({ campusId: campusOf(req), from: from.slice(0, 10), to: to.slice(0, 10) })));
  },
  monthSummary: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Month summary', await monthSummary({ campusId: campusOf(req), ...q })));
  },

  challanDetail: async (req, res) => {
    res.json(ApiResponse.success('Fee challan', await getChallanDetail(parseInt(req.params.challanId), await homeOf(req))));
  },
  waiveFine: async (req, res) => {
    const challanId = parseInt(req.params.challanId);
    const home = await homeOf(req);
    const { removed } = await waiveFine(challanId, home);
    res.json(ApiResponse.success(removed ? `Late fine of Rs ${removed} waived` : 'Late fine waived', await getChallanDetail(challanId, home)));
  },
  voidPayment: async (req, res) => {
    const { paymentId } = matchedData(req, { locations: ['params'] });
    const { reason } = matchedData(req, { locations: ['body'] });
    const detail = await voidPayment({
      paymentId, challanId: parseInt(req.params.challanId), campusId: await homeOf(req), reason, userId: req.user.id,
    });
    res.json(ApiResponse.success('Payment voided', detail));
  },
};
