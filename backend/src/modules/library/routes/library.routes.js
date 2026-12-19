const { Router } = require('express');
const authenticate = require('../../../middlewares/authenticate');
const loadAbility = require('../../../middlewares/loadAbility');
const requirePermission = require('../../../middlewares/requirePermission');
const validate = require('../../../middlewares/validate');
const v = require('../validators/library.validator');
const c = require('../controllers/library.controller');

// Mounted at /campuses/:campusId/library. CASL subject `Library`: Librarian + Campus Admin manage
// (waiving a fine: not the Librarian), Principal reads, Super Admin / School Admin all.
const router = Router({ mergeParams: true });
const g = (action, rules = []) => [authenticate, loadAbility, ...rules, validate, requirePermission(action, 'Library')];

router.get('/settings', ...g('read'), c.settings);
router.put('/settings', ...g('update', v.settings), c.saveSettings);
router.get('/books', ...g('read', v.books), c.books);
router.post('/books', ...g('create', v.createBook), c.createBook);
router.get('/books/:bookId', ...g('read', v.bookId), c.book);
router.patch('/books/:bookId', ...g('update', v.updateBook), c.updateBook);
router.post('/books/:bookId/copies', ...g('create', v.addCopies), c.addCopies);
router.patch('/copies/:copyId', ...g('update', v.updateCopy), c.updateCopy);
router.get('/next-accession', ...g('read'), c.nextAccession);
router.get('/borrowers', ...g('read', v.borrowers), c.borrowers);
router.get('/borrowers/:type/:personId', ...g('read', v.borrower), c.borrower);
router.get('/loans', ...g('read', v.loans), c.loans);
router.post('/loans', ...g('create', v.issue), c.issue);
router.post('/loans/:loanId/return', ...g('update', v.returnBook), c.returnBook);
router.post('/loans/:loanId/renew', ...g('update', v.loanId), c.renew);
router.get('/fines', ...g('read', v.fines), c.fines);
router.post('/loans/:loanId/collect-fine', ...g('update', v.collect), c.collect);
router.post('/loans/:loanId/waive-fine', ...g('waiveFine', v.waive), c.waive);
router.get('/summary', ...g('read', v.summary), c.summary);

module.exports = router;
