const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/schoolExams.service');

const all = (req) => matchedData(req);
const say = (r, done) => (r.problems?.length ? `${done}, except: ${r.problems.join(' · ')}` : done);

module.exports = {
  list: async (req, res) => res.json(ApiResponse.success('School exams', await s.listSchoolExams(all(req)))),
  create: async (req, res) => res.status(201).json(ApiResponse.success('School exam created', { schoolExam: await s.createSchoolExam(req.user.id, all(req)) })),
  update: async (req, res) => {
    const { id, ...data } = all(req);
    const r = await s.updateSchoolExam(id, req.user.id, data);
    res.json(ApiResponse.success(say(r, 'Saved for both campuses'), r));
  },
  status: async (req, res) => {
    const { id, status, force } = all(req);
    const r = await s.setSchoolStatus(id, req.user.id, status, { force });
    res.json(ApiResponse.success(say(r, 'Status changed'), r));
  },
  unlink: async (req, res) => res.json(ApiResponse.success('The campuses now have separate exams', await s.unlinkSchoolExam(all(req).id))),
  levels: async (req, res) => res.json(ApiResponse.success('Classes by level', await s.schoolLevels(all(req).id))),
  savePapers: async (req, res) => {
    const { id, level, papers, markers } = all(req);
    const r = await s.saveLevelPapers(id, level, papers ?? [], { markers: markers ?? [], userId: req.user.id });
    res.json(ApiResponse.success(say(r, `Date sheet saved for ${r.classes} class(es)`), r));
  },
  candidates: async (req, res) => res.json(ApiResponse.success('Candidates', await s.schoolCandidates(all(req).id))),
  rollNumbers: async (req, res) => {
    const { id, ...opts } = all(req);
    const r = await s.schoolRollNumbers(id, opts);
    res.json(ApiResponse.success(`${r.made} roll number(s) given${r.clashes.length ? `; ${r.clashes.length} clash(es)` : ''}`, r));
  },
  results: async (req, res) => {
    const { id, level } = all(req);
    res.json(ApiResponse.success('Results', await s.schoolLevelResults(id, level)));
  },
  gazette: async (req, res) => res.json(ApiResponse.success('School gazette', await s.schoolGazette(all(req).id))),
};
