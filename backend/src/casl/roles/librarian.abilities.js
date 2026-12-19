// Librarian (campus): the campus library: catalogue and stock, issuing and returns, fines
// (collected into the cash book), summary and rules. Waiving a fine stays with the Campus Admin /
// admins. Students' profile (who borrows) is visible, read only.
module.exports = (can, cannot) => {
  can('manage', 'Library');
  cannot('waiveFine', 'Library');
  can('read', 'Student');
  can('read', 'Staff');
};
