const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/signatures.service');

const campus = (req) => Number(req.params.campusId);
const ok = (res, msg, data) => res.json(ApiResponse.success(msg, data));
const bodyOf = (req) => matchedData(req, { locations: ['body'] });

const getMine = async (req, res) => ok(res, 'My signature', await s.mySignature(req.user.id));
const saveMine = async (req, res) => ok(res, 'Signature saved', await s.saveMySignature(req.user.id, matchedData(req).image));
const removeMine = async (req, res) => ok(res, 'Signature removed', await s.removeMySignature(req.user.id));
const waiting = async (req, res) => ok(res, 'Waiting for you', await s.myWaiting(req.user.id));

// the Super Admin keeps signatures for other accounts
const getUser = async (req, res) => ok(res, 'Signature', await s.userSignature(req.user.id, matchedData(req).userId));
const saveUser = async (req, res) => { const d = matchedData(req); ok(res, 'Signature saved', await s.saveUserSignature(req.user.id, d.userId, d.image)); };
const removeUser = async (req, res) => ok(res, 'Signature removed', await s.removeUserSignature(req.user.id, matchedData(req).userId));
const options = async (req, res) => ok(res, 'Signatures', await s.signatureOptions(campus(req), req.user.id));

const getStamp = async (req, res) => ok(res, 'School stamp', await s.campusStamp(campus(req)));
const saveStamp = async (req, res) => ok(res, 'Stamp saved', await s.saveStamp(req.user.id, campus(req), matchedData(req).image));
const removeStamp = async (req, res) => ok(res, 'Stamp removed', await s.removeStamp(campus(req)));

// DMCs: the exam office reads every class; others (form masters, Controller, approvers) are checked in the service
const office = (req) => Boolean(req.ability?.can('read', 'ExamResults'));
const dmcState = async (req, res) => {
  const d = matchedData(req, { locations: ['query'] });
  ok(res, 'DMC signatures', await s.dmcSigning(campus(req), d.examId, d.classGroupId, req.user.id, { office: office(req) }));
};
const signDmc = async (req, res) => ok(res, 'Signed', await s.signDmc(campus(req), bodyOf(req), req.user.id));
const issueDmc = async (req, res) => ok(res, 'Sent for approval', await s.issueDmc(campus(req), bodyOf(req), req.user.id));
const decideDmc = async (req, res) => ok(res, 'Done', await s.decideDmc(campus(req), bodyOf(req), req.user.id));
const withdrawDmcIssue = async (req, res) => ok(res, 'Issue withdrawn', await s.withdrawDmcIssue(campus(req), bodyOf(req), req.user.id));

const issueState = async (req, res) => ok(res, 'Certificate signatures', await s.issueSigning(campus(req), matchedData(req).issueId, req.user.id));
const signIssue = async (req, res) => ok(res, 'Signed', await s.signIssue(campus(req), matchedData(req), req.user.id));

const withdraw = async (req, res) => ok(res, 'Signature taken back', await s.withdrawSignature(campus(req), matchedData(req).signatureId, req.user.id));

module.exports = {
  getMine, saveMine, removeMine, waiting, getUser, saveUser, removeUser, options, getStamp, saveStamp, removeStamp,
  dmcState, signDmc, issueDmc, decideDmc, withdrawDmcIssue, issueState, signIssue, withdraw,
};
