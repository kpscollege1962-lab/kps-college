module.exports = (can, _cannot) => {
  // Admissions desk: entry tests (view), register applicants, take the test fee.
  can('read', 'EntryTest');
  can(['read', 'create', 'update', 'collectFee'], 'EntryTestApplicant');
  // Students' requests at the front desk (document requests, leave, complaints): read and answer.
  can(['read', 'update'], 'StudentRequest');
  // Students' profile of the campus: view.
  can('read', 'Student');
};
