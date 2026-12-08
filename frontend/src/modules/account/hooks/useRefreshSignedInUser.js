import { useEffect } from 'react'
import { useDispatch, useStore } from 'react-redux'
import { updateUser, updateContexts } from '@/modules/auth/store/auth.slice'
import { clearRoleContext } from '@/modules/auth/store/roleContext.slice'
import { openWorkspaceThunk } from '@/modules/auth/store/roleContext.thunks'
import { buildWorkspace, sameWorkspace } from '@/modules/auth/utils/workspace'
import { setAppearance } from '@/ui/state/ui.slice'
import { DEFAULT_APPEARANCE, normalizeAppearance } from '@/ui/appearance'
import { getMyAccountService } from '../services/account.service'

// The user saved at login can be out of date (name title, photo, email changed since).
// Re-read the signed-in account from the server once per app load and update the store,
// so the top bar always shows the current name, e.g. "Mr. HAIDER ALI KHAN".
export const useRefreshSignedInUser = (userId) => {
  const dispatch = useDispatch()
  const store = useStore()

  useEffect(() => {
    if (!userId) return
    let alive = true
    getMyAccountService().then((result) => {
      if (!alive || !result.success) return
      dispatch(updateUser(result.data.user))
      // the person's own look (Settings → Appearance); never chosen = the default look
      dispatch(setAppearance(normalizeAppearance(result.data.user.appearance ?? DEFAULT_APPEARANCE)))
      const contexts = result.data.contexts
      if (Array.isArray(contexts)) {
        dispatch(updateContexts(contexts))
        // A role given or taken away since sign-in: the workspace (all roles at the campus
        // together) opens again with the roles as they are now, at the same campus if possible.
        const active = store.getState().roleContext.activeRole
        if (active?.merged) {
          const next = buildWorkspace(contexts, active.campusId)
          if (!next) dispatch(clearRoleContext())
          else if (!sameWorkspace(active, next)) {
            dispatch(openWorkspaceThunk({ contexts, campusId: next.campusId })).unwrap().catch(() => dispatch(clearRoleContext()))
          }
        }
      }
    })
    return () => { alive = false }
  }, [userId, dispatch, store])
}
