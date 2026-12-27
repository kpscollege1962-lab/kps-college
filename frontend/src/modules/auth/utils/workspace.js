import ROLES from '@/constants/roles'

// ONE workspace per campus: every role the account holds there works together (one sidebar with
// the entries of all of them, one set of permissions). No switching between roles.
// A person with roles at both campuses picks the campus in the sidebar (the roles there combine).

// The "main" role first: it names the workspace and decides Home and an entry's page when
// two roles open different pages for it.
export const ROLE_ORDER = [
  ROLES.SUPER_ADMIN, ROLES.SCHOOL_ADMIN, ROLES.CAMPUS_ADMIN, ROLES.PRINCIPAL, ROLES.EXAM_CONTROLLER,
  ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.PRO, ROLES.LIBRARIAN, ROLES.CHIEF_PROCTOR, ROLES.TEACHER, ROLES.GUARDIAN, ROLES.STUDENT,
]
const rank = (name) => {
  const at = ROLE_ORDER.indexOf(name)
  return at === -1 ? ROLE_ORDER.length : at
}
const byRank = (a, b) => rank(a.roleName) - rank(b.roleName)

// The campuses the account has campus roles at: [{ id, name }] in campus order.
export const workspaceCampuses = (contexts = []) => {
  const map = new Map()
  for (const c of contexts) {
    if (c.layer === 'campus' && c.campusId && !map.has(c.campusId)) {
      map.set(c.campusId, { id: c.campusId, name: c.campusName ?? `Campus #${c.campusId}` })
    }
  }
  return [...map.values()].sort((a, b) => a.id - b.id)
}

// The workspace: { roleId, roleName (main role), roleNames (all, main first), layer, campusId,
// campusName, merged: true }, or null when the account has no role.
//   An account with a GLOBAL role (Super Admin, School Admin) works as before: its global roles.
//   Otherwise: every role at `campusId` (default: the first campus it has roles at).
export const buildWorkspace = (contexts = [], campusId = null) => {
  const globals = contexts.filter((c) => c.layer === 'global').sort(byRank)
  if (globals.length) {
    return {
      roleId: globals[0].roleId,
      roleName: globals[0].roleName,
      roleNames: [...new Set(globals.map((c) => c.roleName))],
      layer: 'global',
      campusId: null,
      campusName: null,
      merged: true,
    }
  }
  const campuses = workspaceCampuses(contexts)
  if (!campuses.length) return null
  const campus = campuses.find((c) => c.id === Number(campusId)) ?? campuses[0]
  const here = contexts.filter((c) => c.layer === 'campus' && c.campusId === campus.id).sort(byRank)
  return {
    roleId: here[0].roleId,
    roleName: here[0].roleName,
    roleNames: [...new Set(here.map((c) => c.roleName))],
    layer: 'campus',
    campusId: campus.id,
    campusName: campus.name,
    merged: true,
  }
}

// Same workspace (same campus, same roles)?
export const sameWorkspace = (a, b) =>
  Boolean(a && b) &&
  (a.campusId ?? null) === (b.campusId ?? null) &&
  (a.roleNames ?? [a.roleName]).join() === (b.roleNames ?? [b.roleName]).join()
