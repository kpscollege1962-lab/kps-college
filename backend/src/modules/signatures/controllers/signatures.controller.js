const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/signatures.service');

const campus = (req) => Number(req.params.campusId);
const ok = (res, msg, data) => res.json(ApiResponse.success(msg, data));

const getMine = async (req, res) => ok(res, 'My signature', await s.mySignature(req.user.id));
const saveMine = async (req, res) => ok(res, 'Signature saved', await s.saveMySignature(req.user.id, matchedData(req).image));
const removeMine = async (req, res) => ok(res, 'Signature removed', await s.removeMySignature(req.user.id));
const saveStamp = async (req, res) => { const d = matchedData(req); ok(res, 'Stamp saved', await s.saveStamp(req.user.id, d.campusId, d.image)); };
const removeStamp = async (req, res) => ok(res, 'Stamp removed', await s.removeStamp(req.user.id, matchedData(req).campusId));

const dmcState = async (req, res) => {
  const d = matchedData(req, { locations: ['query'] });
  ok(res, 'DMC signatures', await s.dmcSigning(campus(req), d.examId, d.classGroupId, req.user.id));
};
const signDmc = async (req, res) => ok(res, 'Signed', await s.signDmc(campus(req), matchedData(req, { locations: ['body'] }), req.user.id));

const issueState = async (req, res) => ok(res, 'Certificate signatures', await s.issueSigning(campus(req), matchedData(req).issueId, req.user.id));
const signIssue = async (req, res) => ok(res, 'Signed', await s.signIssue(campus(req), matchedData(req), req.user.id));

const withdraw = async (req, res) => ok(res, 'Signature taken back', await s.withdrawSignature(campus(req), matchedData(req).signatureId, req.user.id));

module.exports = { getMine, saveMine, removeMine, saveStamp, removeStamp, dmcState, signDmc, issueState, signIssue, withdraw };
