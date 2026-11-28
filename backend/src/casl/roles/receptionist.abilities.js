module.exports = (can, _cannot) => {
  // Admissions desk: entry tests (view), register applicants, take the test fee.
  can('read', 'EntryTest');
  can(['read', 'create', 'update', 'collectFee'], 'EntryTestApplicant');
};
