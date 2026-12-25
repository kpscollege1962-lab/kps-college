const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/cards.service');

const ok = (res, msg, data) => res.json(ApiResponse.success(msg, data));
const campus = (req) => Number(req.params.campusId);
const data = (req) => matchedData(req);

module.exports = {
  // templates
  listTemplates: async (req, res) => ok(res, 'Templates', await s.listTemplates(campus(req), req.user.id, data(req))),
  getTemplate: async (req, res) => ok(res, 'Template', { template: await s.getTemplate(campus(req), data(req).templateId) }),
  createTemplate: async (req, res) => ok(res, 'Template saved', { template: await s.createTemplate(campus(req), req.user.id, data(req)) }),
  updateTemplate: async (req, res) => {
    const { templateId, ...rest } = data(req);
    ok(res, 'Template saved', { template: await s.updateTemplate(campus(req), req.user.id, templateId, rest) });
  },
  uploadAsset: async (req, res) => ok(res, 'Picture uploaded', await s.uploadAsset(req.file)),

  // people
  sample: async (req, res) => ok(res, 'Sample', await s.campusSample(campus(req))),
  people: async (req, res) => ok(res, 'People', await s.listPeople(campus(req), data(req))),
  person: async (req, res) => {
    const d = data(req);
    ok(res, 'Details', await s.personPreview(campus(req), d.type, d.personId));
  },

  // the school's own documents: printed for chosen people
  documentPrint: async (req, res) => {
    const { templateId, ...rest } = data(req);
    ok(res, 'Document', await s.documentPrint(campus(req), templateId, rest));
  },

  // printouts: which design each printout uses
  listUses: async (req, res) => ok(res, 'Printouts', await s.listUses(campus(req))),
  setUse: async (req, res) => {
    const d = data(req);
    ok(res, 'Saved', await s.setUse(campus(req), req.user.id, d.purpose, d.templateId ?? null));
  },
  printDesign: async (req, res) => ok(res, 'Print design', await s.printDesign(campus(req), data(req).purpose)),

  // issues
  listIssues: async (req, res) => ok(res, 'Issued', await s.listIssues(campus(req))),
  createIssue: async (req, res) => ok(res, 'Issued', await s.createIssue(campus(req), req.user.id, data(req))),
  getIssue: async (req, res) => ok(res, 'Issue', await s.getIssue(campus(req), data(req).issueId)),
  updateIssue: async (req, res) => {
    const { issueId, ...rest } = data(req);
    ok(res, 'Saved', await s.updateIssue(campus(req), issueId, rest, req.user.id));
  },
  withdrawIssue: async (req, res) => {
    const d = data(req);
    ok(res, 'Withdrawn', await s.withdrawIssue(campus(req), d.issueId, req.user.id, d.reason));
  },
  reissue: async (req, res) => ok(res, 'Re-issued', await s.reissue(campus(req), data(req).issueId, req.user.id)),
  updateItem: async (req, res) => {
    const { issueId, itemId, ...rest } = data(req);
    ok(res, 'Saved', { item: await s.updateItem(campus(req), issueId, itemId, rest, req.user.id) });
  },

  // the person's own cards; the public check
  myCards: async (req, res) => ok(res, 'My cards', await s.myCards(req.user.id)),
  verify: async (req, res) => ok(res, 'Card check', await s.verify(data(req).code)),
};
