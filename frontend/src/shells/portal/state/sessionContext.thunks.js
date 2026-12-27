import { createAsyncThunk } from '@reduxjs/toolkit'
import { listAcademicSessionsService } from '@/modules/academic-sessions/services/academicSessions.service'

export const loadSessionsThunk = createAsyncThunk(
  'sessionContext/loadSessions',

  async (_arg, { rejectWithValue, getState }) => {
    // the campus of the workspace (campus accounts): which session is "current" there. Two sessions
    // may be active at once: the old one until the campus's students are promoted, then the new one.
    const campusId = getState().roleContext?.activeRole?.campusId ?? undefined
    const result = await listAcademicSessionsService({ limit: 100, campusId })
    if (!result.success) return rejectWithValue(result)

    const sessions = result.data.data ?? []

    const activeSession =
      sessions.find((s) => s.id === result.data.currentId) ??
      sessions.find((s) => s.status === 'active')   ??
      sessions.find((s) => s.status === 'upcoming') ??
      sessions[0]                                   ??
      null

    return { sessions, activeSession }
  },

  {
    // Skip the API call if sessions are already loaded and this is not a
    // forced refresh. Prevents redundant fetches on role switch.
    condition: (arg, { getState }) => {
      const force = arg?.force ?? false
      if (force) return true
      const { sessions, loadStatus } = getState().sessionContext
      if (sessions.length > 0 && !loadStatus.loading) return false
      return true
    },
  }
)
