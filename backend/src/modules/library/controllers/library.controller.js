const { moneyActor } = require('../../../utils/moneyActor');
const { matchedData } = require('express-validator');
const ApiResponse = require('../../../utils/ApiResponse');
const s = require('../services/library.service');

const campus = (req) => parseInt(req.params.campusId);
const d = (req) => matchedData(req);
const ok = (res, message, data, status = 200) => res.status(status).json(ApiResponse.success(message, data));

module.exports = {
  settings: async (req, res) => ok(res, 'Library rules', { settings: await s.getSettings(campus(req)) }),
  saveSettings: async (req, res) => ok(res, 'Library rules saved', { settings: await s.saveSettings(campus(req), d(req)) }),
  books: async (req, res) => ok(res, 'Books', await s.listBooks(campus(req), d(req))),
  book: async (req, res) => ok(res, 'Book', await s.getBook(campus(req), d(req).bookId)),
  createBook: async (req, res) => ok(res, 'Book added', await s.createBook(campus(req), d(req), req.user.id), 201),
  updateBook: async (req, res) => { const v = d(req); ok(res, 'Book saved', { book: await s.updateBook(campus(req), v.bookId, v) }); },
  addCopies: async (req, res) => { const v = d(req); ok(res, 'Copies added', await s.addCopies(campus(req), v.bookId, v), 201); },
  updateCopy: async (req, res) => { const v = d(req); ok(res, 'Copy saved', { copy: await s.updateCopy(campus(req), v.copyId, v) }); },
  nextAccession: async (req, res) => ok(res, 'Next accession number', { next: await s.nextAccession(campus(req)) }),
  borrowers: async (req, res) => ok(res, 'Borrowers', await s.searchBorrowers(campus(req), d(req).q)),
  borrower: async (req, res) => { const v = d(req); ok(res, 'Borrower', await s.borrowerAccount(campus(req), v.type, v.personId)); },
  issue: async (req, res) => ok(res, 'Book issued', { loan: await s.issueBook(campus(req), d(req), req.user.id) }, 201),
  returnBook: async (req, res) => { const v = d(req); ok(res, 'Book returned', { loan: await s.returnBook(campus(req), v.loanId, v, req.user.id) }); },
  renew: async (req, res) => ok(res, 'Loan renewed', { loan: await s.renewLoan(campus(req), d(req).loanId) }),
  loans: async (req, res) => ok(res, 'Loans', await s.listLoans(campus(req), d(req))),
  fines: async (req, res) => ok(res, 'Fines', await s.listFines(campus(req), d(req))),
  collect: async (req, res) => { const v = d(req); ok(res, 'Fine collected', { loan: await s.collectFine(campus(req), v.loanId, v, req.user.id, await moneyActor(req)) }); },
  waive: async (req, res) => { const v = d(req); ok(res, 'Fine waived', { loan: await s.waiveFine(campus(req), v.loanId, v.reason, req.user.id) }); },
  summary: async (req, res) => ok(res, 'Library summary', await s.summary(campus(req), d(req))),
  mine: async (req, res) => ok(res, 'My library', await s.myLibrary(req.user.id)),
};
