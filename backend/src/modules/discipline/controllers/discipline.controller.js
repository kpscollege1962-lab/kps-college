const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const svc = require('../services/discipline.service');

const campusOf = (req) => parseInt(req.params.campusId);
const q = (req) => matchedData(req, { locations: ['query'] });
const ok = (res, msg, data) => res.json(ApiResponse.success(msg, data));

module.exports = {
  rules: async (req, res) => {
    const { all } = q(req);
    // the hidden rules only for whoever may edit them
    const mayEdit = Boolean(all) && req.ability?.can('update', 'DisciplineRule');
    ok(res, 'Rules', await svc.listRules({ campusId: campusOf(req), all: mayEdit }));
  },
  createRule: async (req, res) => ok(res, 'Rule added', await svc.createRule({ campusId: campusOf(req), ...matchedData(req, { locations: ['body'] }), userId: req.user.id })),
  updateRule: async (req, res) => ok(res, 'Rule saved', await svc.updateRule({ campusId: campusOf(req), ...matchedData(req), userId: req.user.id })),
  deleteRule: async (req, res) => ok(res, 'Rule deleted', await svc.deleteRule({ campusId: campusOf(req), ...matchedData(req) })),

  people: async (req, res) => ok(res, 'People', await svc.searchPeople({ campusId: campusOf(req), ...q(req) })),
  records: async (req, res) => ok(res, 'Disciplinary records', await svc.listRecords({ campusId: campusOf(req), ...q(req) })),
  createRecord: async (req, res) => ok(res, 'Record added', await svc.createRecord({
    campusId: campusOf(req), ...matchedData(req, { locations: ['body'] }), file: req.file ?? null, userId: req.user.id,
  })),
  deleteRecord: async (req, res) => ok(res, 'Record deleted', await svc.deleteRecord({ campusId: campusOf(req), ...matchedData(req) })),

  // /me/discipline: the signed-in student's own records
  myRecords: async (req, res) => ok(res, 'My disciplinary record', await svc.myRecords({ userId: req.user.id })),

  // /discipline/students/:studentId (the student's profile; campus = the student's own)
  studentRecords: async (req, res) => ok(res, 'Disciplinary records', await svc.studentRecords(matchedData(req))),
  createStudentRecord: async (req, res) => {
    const { studentId, ...fields } = matchedData(req);
    ok(res, 'Record added', await svc.createRecord({
      campusId: req.campusId, studentId, ...fields, file: req.file ?? null, userId: req.user.id,
    }));
  },
  deleteStudentRecord: async (req, res) => ok(res, 'Record deleted', await svc.deleteRecord(matchedData(req))),

  clearances: async (req, res) => ok(res, 'Discipline clearances', await svc.listClearances({ campusId: campusOf(req), ...q(req) })),
  clearanceStatus: async (req, res) => ok(res, 'Discipline clearance', await svc.clearanceStatus({ campusId: campusOf(req), ...matchedData(req) })),
  close: async (req, res) => ok(res, 'Discipline account closed', await svc.closeAccount({ campusId: campusOf(req), ...matchedData(req), userId: req.user.id })),
  reopen: async (req, res) => ok(res, 'Discipline account reopened', await svc.reopenAccount({ campusId: campusOf(req), ...matchedData(req), userId: req.user.id })),
};
