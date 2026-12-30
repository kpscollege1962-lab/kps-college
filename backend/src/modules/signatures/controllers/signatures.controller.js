const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/signatures.service');

const campus = (req) => Number(req.params.campusId);
const ok = (res, msg, data) => res.json(ApiResponse.success(msg, data));

const getMine = async (req, res) => ok(res, 'My signature', await s.mySignature(req.user.id));
const saveMine = async (req, res) => ok(res, 'Signature saved', await s.saveMySignature(req.user.id, matchedData(req).image));
const removeMine = async (req, res) => ok(res, 'Signature removed', await s.removeMySignature(req.user.id));
const waiting = async (req, res) => ok(res, 'Waiting for you', await s.myWaiting(req.user.id));

// the Super Admin keeps signatures for other accounts
const getUser = async (req, res) => ok(res, 'Signature', await s.userSignature(req.user.id, matchedData(req).userId));
const saveUser = async (req, res) => { const d = matchedData(req); ok(res, 'Signature saved', await s.saveUserSignature(req.user.id, d.userId, d.image)); };
const removeUser = async (req, res) => ok(res, 'Signature removed', await s.removeUserSignature(req.user.id, matchedData(req).userId));

const getStamp = async (req, res) => ok(res, 'School stamp', await s.campusStamp(campus(req)));
const saveStamp = async (req, res) => ok(res, 'Stamp saved', await s.saveStamp(req.user.id, campus(req), matchedData(req).image));
const removeStamp = async (req, res) => ok(res, 'Stamp removed', await s.removeStamp(campus(req)));

// DMCs: the exam office reads every class; others (form masters, Controller, approvers) are checked in the service
const office = (req) => Boolean(req.ability?.can('read', 'ExamResults'));
const dmcState = async (req, res) => {
  const d = matchedData(req, { locations: ['query'] });
  ok(res, 'DMC signatures', await s.dmcSigning(campus(req), d.examId, d.classGroupId, req.user.id, { office: office(req) }));
};
const issueState = async (req, res) => ok(res, 'Certificate signatures', await s.issueSigningById(campus(req), matchedData(req).issueId));

const modes = async (req, res) => ok(res, 'Signing', await s.signingOverview(campus(req)));
const saveModes = async (req, res) => ok(res, 'Signing saved', await s.saveSigningModes(campus(req), matchedData(req).modes));
const print = async (req, res) => {
  const d = matchedData(req, { locations: ['query'] });
  const out = await s.printSigns(campus(req), d.doc, { receivers: Boolean(d.receivers) });
  ok(res, 'Signatures', out);
};

module.exports = {
  getMine, saveMine, removeMine, waiting, getUser, saveUser, removeUser, getStamp, saveStamp, removeStamp,
  dmcState, issueState, modes, saveModes, print,
};
