import { createAsyncThunk } from '@reduxjs/toolkit'
import { fetchAbilitiesService } from '../services/abilities.service'
import { buildWorkspace } from '../utils/workspace'

// Opens the account's workspace at a campus (all its roles there together) and fetches the
// merged CASL rules. campusId null = the first campus (or the global roles).
export const openWorkspaceThunk = createAsyncThunk(
  'roleContext/openWorkspace',
  async ({ contexts, campusId = null }, { rejectWithValue }) => {
    const workspace = buildWorkspace(contexts, campusId)
    if (!workspace) return rejectWithValue({ success: false, message: 'This account has no role yet. Ask the school office.' })

    const abilitiesResult = await fetchAbilitiesService(workspace.campusId)
    if (!abilitiesResult.success) return rejectWithValue(abilitiesResult)

    return {
      context: workspace,
      rules: abilitiesResult.data?.rules ?? [],
    }
  }
)
