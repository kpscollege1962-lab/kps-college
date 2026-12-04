const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const { listOpeningBalances, saveOpeningBalances } = require('../services/openingBalances.service');

const campusOf = (req) => parseInt(req.params.campusId);

module.exports = {
  list: async (req, res) => {
    const q = matchedData(req, { locations: ['query'] });
    res.json(ApiResponse.success('Opening balances', await listOpeningBalances({ campusId: campusOf(req), ...q })));
  },
  save: async (req, res) => {
    const d = matchedData(req, { locations: ['body'] });
    const r = await saveOpeningBalances({ campusId: campusOf(req), ...d, rows: d.rows || [], userId: req.user.id });
    res.json(ApiResponse.success(r.locked ? `Saved. ${r.locked} already on a challan were not changed` : 'Opening balances saved', r));
  },
};
