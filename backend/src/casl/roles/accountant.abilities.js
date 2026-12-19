// Accountant (campus): the students' fee accounts and the campus cash book.
//   - May: see students' fee accounts, generate / print challans, receive payments (receipts), the
//     defaulters and collection reports, close a student's fee account (fee clearance for the SLC)
//     or reopen it; Cash & bank (other income, transfers), expenses (pending until approved),
//     profit & loss (totals only).
//   - May NOT: change fee heads or amounts (fee setup, student fees, old dues), give concessions,
//     waive fines, cancel challans, void payments; see staff pay (payroll, salary structures,
//     advances: the day book shows salaries only as totals) or staff personal data; anything of
//     the examination (entry tests are run by the exam office / reception).
module.exports = (can, _cannot) => {
  // Fees
  can('read', ['FeeHead', 'FeeStructure', 'FeeSettings', 'FeeConcession', 'FeeReports']);
  can(['read', 'create'], 'FeeChallan');
  can(['read', 'create'], 'FeePayment');
  can(['read', 'create', 'reopen'], 'FeeClearance');
  // Cash book and expenses (approval, paying and voiding stay with the Campus Admin / admins)
  can('read', ['FinanceAccount', 'FinanceTransaction', 'Expense', 'FinanceReports']);
  can('create', ['FinanceTransaction', 'Expense']);
  // Students' profile of the campus (whose account it is): view.
  can('read', 'Student');
};
