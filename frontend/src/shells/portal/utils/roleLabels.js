const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  SCHOOL_ADMIN: 'School Admin',
  CAMPUS_ADMIN: 'Campus Admin',
  PRINCIPAL: 'Principal',
  TEACHER: 'Teacher',
  EXAM_CONTROLLER: 'Exam Controller',
  ACCOUNTANT: 'Accountant',
  RECEPTIONIST: 'Receptionist',
  LIBRARIAN: 'Librarian',
  PRO: 'PRO',
  CHIEF_PROCTOR: 'Chief Proctor',
  GUARDIAN: 'Guardian',
  STUDENT: 'Student',
}

export const roleLabel = (roleName) =>
  ROLE_LABELS[roleName] ??
  String(roleName ?? '')
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ')


// "Teacher · Accountant": every role of the workspace, main role first.
export const rolesLabel = (context) =>
  (context?.roleNames ?? [context?.roleName]).filter(Boolean).map(roleLabel).join(' · ')

export const contextLabels = (context) =>
  context.layer === 'campus'
    ? { primary: rolesLabel(context), secondary: context.campusName ?? `Campus #${context.campusId}` }
    : { primary: rolesLabel(context), secondary: 'All campuses' }