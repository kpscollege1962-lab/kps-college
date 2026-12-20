import { useCallback, useMemo } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { openWorkspaceThunk } from '../store/roleContext.thunks'
import { clearRoleContext } from '../store/roleContext.slice'
import { workspaceCampuses } from '../utils/workspace'

// The signed-in account's workspace: ALL its roles at one campus together (utils/workspace.js).
//   activeRole.roleName  = the main role; activeRole.roleNames = every role (hasRole checks one)
//   myCampuses           = campuses the account has roles at; more than one = campus picker
//   openWorkspace(id)    = open (or refresh) the workspace at that campus
// Global accounts (Super Admin, School Admin) have no campus here: each campus page has its own
// campus filter, with "Both campuses" where the page shows both (shells/portal/hooks/useCampusScope).
export const useRoleContext = () => {
  const dispatch = useDispatch()

  const { activeRole: baseRole, rules, selectStatus } = useSelector(
    (state) => state.roleContext
  )
  const contexts = useSelector((state) => state.auth.contexts)
  // campuses where the exam office opened paper making to this teacher (/me/account, step 38)
  const paperMakingKey = useSelector((state) => (state.auth.user?.paperMaking ?? []).join(','))
  const activeRole = useMemo(() => {
    if (!baseRole) return baseRole
    const paperMaking = paperMakingKey.split(',').includes(String(baseRole.campusId))
    return paperMaking === Boolean(baseRole.paperMaking) ? baseRole : { ...baseRole, paperMaking }
  }, [baseRole, paperMakingKey])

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

  return {
    activeRole,
    baseRole,
    roleNames,
    hasRole,
    rules,
    selectStatus,
    contexts,
    myCampuses,

    openWorkspace,
    clearContext,
  }
}
