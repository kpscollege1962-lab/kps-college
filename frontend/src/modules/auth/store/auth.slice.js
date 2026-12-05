import { createSlice } from '@reduxjs/toolkit'
import { persistReducer } from 'redux-persist'
import sessionStorage from 'redux-persist/lib/storage/session'
import { authExtraReducers } from './auth.reducers'

// user shape from backend: { id, first_name, last_name, username, email,
//                            phone, profile_photo, is_active, last_login_at }
// contexts shape from backend: [{ roleId, roleName, layer, campusId, campusName }]

const statusTemplate = { loading: false, success: null, message: '' }

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    contexts: [],
    accessToken: null,
    refreshToken: null,
    isAuthenticated: false,

    loginStatus:  { ...statusTemplate },
    logoutStatus: { ...statusTemplate },

    
  },
  reducers: {
    // After the person changes their own photo / email / phone in Settings.
    updateUser(state, action) {
      if (state.user) state.user = { ...state.user, ...action.payload }
    },
    // The roles as they are now (read on every app load).
    updateContexts(state, action) {
      if (Array.isArray(action.payload)) state.contexts = action.payload
    },
    clearAuth(state) {
      state.user = null
      state.contexts = []
      state.accessToken = null
      state.refreshToken = null
      state.isAuthenticated = false
    },
  },
  extraReducers: authExtraReducers,
})

const authPersistConfig = {
  key: 'auth',
  storage: sessionStorage,
  whitelist: ['user', 'contexts', 'accessToken', 'refreshToken', 'isAuthenticated'],
}

export const persistedAuthReducer = persistReducer(authPersistConfig, authSlice.reducer)

export const { clearAuth, updateUser, updateContexts } = authSlice.actions
export default authSlice.reducer
