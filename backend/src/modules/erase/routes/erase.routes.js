const { Router } = require('express');
const { param, body, matchedData } = require('express-validator');
const authenticate = require('../../../middlewares/authenticate');
const validate = require('../../../middlewares/validate');
const ApiResponse = require('../../../utils/ApiResponse');
const svc = require('../services/erase.service');

// /erase/students/:id, /erase/staff/:id: delete a person completely (Super Admin only: checked in
// the service). GET = what would go and what stops it; DELETE {confirm: 'DELETE'} = do it.
const router = Router();
const kindOf = (req) => (req.params.kind === 'students' ? 'student' : 'staff');
const id = [param('kind').isIn(['students', 'staff']), param('id').isInt({ min: 1 }).toInt()];

router.get('/:kind/:id', authenticate, ...id, validate, async (req, res) => {
  const { id: personId } = matchedData(req);
  res.json(ApiResponse.success('Delete check', await svc.deleteCheck({ kind: kindOf(req), id: personId, actorId: req.user.id })));
});
router.delete('/:kind/:id', authenticate, ...id, body('confirm').isString().isLength({ max: 20 }), validate, async (req, res) => {
  const { id: personId, confirm } = matchedData(req);
  res.json(ApiResponse.success('Deleted completely', await svc.deletePerson({ kind: kindOf(req), id: personId, actorId: req.user.id, confirm })));
});

module.exports = router;
