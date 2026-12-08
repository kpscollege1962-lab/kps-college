import { mapAsyncReducers } from '@/app/store/store.utils'
import { openWorkspaceThunk } from './roleContext.thunks'
import { logoutThunk } from './auth.thunks'

const statusTemplate = { loading: false, success: null, message: '' }

export const roleContextExtraReducers = (builder) => {
  // Clear context automatically when the user logs out
  builder.addCase(logoutThunk.fulfilled, (state) => {
    state.activeRole    = null
    state.rules         = []
    state.workingCampus = null
    state.selectStatus  = { ...statusTemplate }
  })

  mapAsyncReducers(builder, openWorkspaceThunk, 'selectStatus', {
    onFulfilled: (state, action) => {
      const next = action.payload.context
      // a Super Admin keeps the Working campus when the workspace is refreshed
      const keepCampus = next.layer === 'global' && state.activeRole?.layer === 'global'
      state.activeRole    = next
      state.rules         = action.payload.rules
      if (!keepCampus) state.workingCampus = null
    },
  })
}