import { createSlice } from '@reduxjs/toolkit'
import { persistReducer } from 'redux-persist'
import storage from 'redux-persist/lib/storage'

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    theme: 'light', // 'light' | 'dark'
    style: 'glass', // 'glass' | 'neu' (soft, neumorphism) | 'classic' (plain, the old look)
    palette: 'kps', // colours: 'kps' | 'aurora' | 'emerald' | 'frosted'
  },
  reducers: {
    toggleTheme: (state) => {
      state.theme = state.theme === 'light' ? 'dark' : 'light'
    },
    setTheme: (state, action) => {
      state.theme = action.payload
    },
    setPalette: (state, action) => {
      state.palette = action.payload
    },
    // { theme, style, palette } (any of them), e.g. the person's saved choice after sign-in
    setAppearance: (state, action) => {
      const { theme, style, palette } = action.payload ?? {}
      if (theme) state.theme = theme
      if (style) state.style = style
      if (palette) state.palette = palette
    },
  },
})

const uiPersistConfig = {
  key: 'ui',
  storage,
}

export const persistedUiReducer = persistReducer(uiPersistConfig, uiSlice.reducer)

export const { toggleTheme, setTheme, setPalette, setAppearance } = uiSlice.actions
export default uiSlice.reducer
