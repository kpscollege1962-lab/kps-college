module.exports = (can, _cannot) => {
  // Fees: sees the setup, generates and prints challans, receives payments, reads the reports.
  // Cannot change fee amounts or settings, give concessions, waive fines, cancel challans or void payments.
  can('read', ['FeeHead', 'FeeStructure', 'FeeSettings', 'FeeConcession', 'FeeReports']);
  can(['read', 'create'], 'FeeChallan');
  can(['read', 'create'], 'FeePayment');
  // Finance: sees accounts, the day book and reports; records other income / transfers and expenses
  // (pending until an admin approves); prepares payroll drafts. Cannot approve, pay, void or cancel.
  can('read', ['FinanceAccount', 'FinanceTransaction', 'Expense', 'SalaryStructure', 'StaffAdvance', 'Payroll', 'FinanceReports']);
  can('create', ['FinanceTransaction', 'Expense', 'Payroll']);
  can('update', 'Payroll');
  // Admission test fees: view applicants and take the fee.
  can(['read', 'collectFee'], 'EntryTestApplicant');
  can('read', 'EntryTest');
  // Students' profile of the campus: view.
  can('read', 'Student');
};
