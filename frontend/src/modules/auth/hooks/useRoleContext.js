import { useCallback, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { openWorkspaceThunk } from '../store/roleContext.thunks'
import { clearRoleContext, setWorkingCampus } from '../store/roleContext.slice'
import { workspaceCampuses } from '../utils/workspace'

// Global roles that work INSIDE a campus picked in the sidebar instead of belonging to one.
const CAMPUS_PICKER_ROLES = ['SUPER_ADMIN']

// The signed-in account's workspace: ALL its roles at one campus together (utils/workspace.js).
//   activeRole.roleName  = the main role; activeRole.roleNames = every role (hasRole checks one)
//   myCampuses           = campuses the account has roles at; more than one = campus picker
//   openWorkspace(id)    = open (or refresh) the workspace at that campus
export const useRoleContext = () => {
  const dispatch = useDispatch()

  const { activeRole: baseRole, rules, selectStatus, workingCampus } = useSelector(
    (state) => state.roleContext
  )
  const contexts = useSelector((state) => state.auth.contexts)

  const canPickCampus =
    !!baseRole && baseRole.layer === 'global' && CAMPUS_PICKER_ROLES.includes(baseRole.roleName)

  const activeRole = useMemo(() => {
    if (!baseRole || !canPickCampus || !workingCampus) return baseRole
    return { ...baseRole, campusId: workingCampus.id, campusName: workingCampus.name }
  }, [baseRole, canPickCampus, workingCampus])

  const roleNames = useMemo(
    () => (baseRole ? baseRole.roleNames ?? [baseRole.roleName] : []),
    [baseRole]
  )
  const hasRole = useCallback((name) => roleNames.includes(name), [roleNames])

  const myCampuses = useMemo(
    () => (baseRole?.layer === 'campus' ? workspaceCampuses(contexts) : []),
    [baseRole, contexts]
  )

  const openWorkspace = (campusId = null) =>
    dispatch(openWorkspaceThunk({ contexts, campusId })).unwrap()

  const clearContext = () => dispatch(clearRoleContext())

  const pickCampus = (campus) =>
    dispatch(setWorkingCampus(campus ? { id: campus.id, name: campus.name } : null))

  return {
    activeRole,
    baseRole,
    roleNames,
    hasRole,
    rules,
    selectStatus,
    contexts,
    myCampuses,
    canPickCampus,
    workingCampus: canPickCampus ? workingCampus ?? null : null,

    openWorkspace,
    clearContext,
    setWorkingCampus: pickCampus,
  }
}
