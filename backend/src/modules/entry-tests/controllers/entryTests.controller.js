const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/entryTests.service');

const campus = (req) => Number(req.params.campusId);
const d = (req) => matchedData(req);
const raw = (req) => ({ ...req.body, ...matchedData(req) });
const ok = (res, message, payload, status = 200) => res.status(status).json(ApiResponse.success(message, payload));

module.exports = {
  list: async (req, res) => ok(res, 'Entry tests', await s.listTests(campus(req))),
  create: async (req, res) => ok(res, 'Entry test created', { test: await s.createTest(campus(req), req.user.id, d(req)) }, 201),
  get: async (req, res) => ok(res, 'Entry test', { test: await s.getTest(campus(req), d(req).testId) }),
  update: async (req, res) => ok(res, 'Entry test saved', { test: await s.updateTest(campus(req), d(req).testId, d(req)) }),
  status: async (req, res) => ok(res, 'Status changed', { test: await s.setStatus(campus(req), d(req).testId, d(req).status) }),
  remove: async (req, res) => { await s.deleteTest(campus(req), d(req).testId); ok(res, 'Entry test deleted', {}); },
  classPapers: async (req, res) => {
    const v = d(req);
    ok(res, 'Subjects saved', { test: await s.saveClassPapers(campus(req), v.testId, v.classGroupId, v.papers) });
  },
  applicants: async (req, res) => ok(res, 'Applicants', await s.listApplicants(campus(req), d(req).testId, d(req))),
  createApplicant: async (req, res) => ok(res, 'Applicant registered', { applicant: await s.createApplicant(campus(req), d(req).testId, req.user.id, raw(req), req.file) }, 201),
  updateApplicant: async (req, res) => {
    const v = d(req);
    ok(res, 'Applicant saved', { applicant: await s.updateApplicant(campus(req), v.testId, v.applicantId, raw(req), req.file) });
  },
  deleteApplicant: async (req, res) => { await s.deleteApplicant(campus(req), d(req).testId, d(req).applicantId); ok(res, 'Applicant removed', {}); },
  fee: async (req, res) => ok(res, 'Fee received', { applicant: await s.receiveFee(campus(req), d(req).testId, d(req).applicantId, req.user.id, d(req)) }),
  undoFee: async (req, res) => ok(res, 'Fee taken back', { applicant: await s.undoFee(campus(req), d(req).testId, d(req).applicantId, req.user.id, d(req)) }),
  rollNumbers: async (req, res) => ok(res, 'Roll numbers given', await s.generateRollNumbers(campus(req), d(req).testId, d(req))),
  marks: async (req, res) => ok(res, 'Marks', await s.getMarks(campus(req), d(req).testId, d(req).classGroupId)),
  saveMarks: async (req, res) => ok(res, 'Marks saved', await s.saveMarks(campus(req), d(req).testId, req.user.id, d(req))),
  merit: async (req, res) => ok(res, 'Merit list', await s.meritList(campus(req), d(req).testId, d(req))),
  decision: async (req, res) => ok(res, 'Decision saved', { applicant: await s.setDecision(campus(req), d(req).testId, d(req).applicantId, d(req)) }),
  nextGr: async (req, res) => ok(res, 'Next GR number', { grNo: await s.nextGrNo() }),
  admit: async (req, res) => ok(res, 'Admitted', { applicant: await s.admit(campus(req), d(req).testId, d(req).applicantId, req.user.id, d(req)) }),
};
