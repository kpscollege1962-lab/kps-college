// Chief Proctor (campus; client, Dec 2026): a TEACHER (the account keeps its Teacher role, the roles
// work together) who also keeps discipline at the campus:
//   - the school's disciplinary rules and regulations: view and add / edit (deleting = Super Admin)
//   - disciplinary records (with uploads) on students' and staff profiles: view and add, never delete
//   - discipline clearance: closes a leaving student's discipline account; no SLC until it is closed
module.exports = (can, _cannot) => {
  can(['read', 'create', 'update'], 'DisciplineRule');
  can(['read', 'create'], 'DisciplineRecord');
  can(['read', 'create', 'reopen'], 'DisciplineClearance');
  // whom the records are about: students' and staff profiles of the campus (view)
  can('read', ['Student', 'Staff']);
};
