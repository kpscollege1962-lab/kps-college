// Settings → Appearance: light / dark, the style (glass, soft = neumorphism, classic) and the
// colours (src/styles/appearance.css). Saved on the person's own account (PATCH /me/appearance)
// and in this browser; index.html applies the browser copy before the app starts (no flash).
export const STYLES = [
  { id: 'glass', name: 'Glass', note: 'See-through frosted panels on a soft colour background' },
  { id: 'neu', name: 'Soft', note: 'Neumorphism: raised and pressed shapes, no lines' },
  { id: 'classic', name: 'Classic', note: 'Plain white with lines (the old look)' },
]
export const PALETTES = [
  { id: 'kps', name: 'KPS Blue', note: 'The school letterhead', swatch: ['#e0f2fe', '#0ea5e9', '#3b3f98'] },
  { id: 'aurora', name: 'Aurora', note: 'Violet and teal', swatch: ['#ede9fe', '#14b8a6', '#6d28d9'] },
  { id: 'emerald', name: 'Emerald', note: 'Green and teal', swatch: ['#d1fae5', '#14b8a6', '#047857'] },
  { id: 'frosted', name: 'Graphite', note: 'Quiet grey', swatch: ['#f1f5f9', '#94a3b8', '#334155'] },
]
export const DEFAULT_APPEARANCE = { theme: 'light', style: 'glass', palette: 'kps' }

// anything unknown falls back to the default (older browsers kept palette 'classic')
export const normalizeAppearance = ({ theme, style, palette } = {}) => ({
  theme: theme === 'dark' ? 'dark' : 'light',
  style: palette === 'classic' ? 'classic' : STYLES.some((s) => s.id === style) ? style : DEFAULT_APPEARANCE.style,
  palette: PALETTES.some((p) => p.id === palette) ? palette : DEFAULT_APPEARANCE.palette,
})

export const applyAppearance = (appearance) => {
  const a = normalizeAppearance(appearance)
  const root = document.documentElement
  root.classList.toggle('dark', a.theme === 'dark')
  root.dataset.style = a.style
  root.dataset.palette = a.palette
}
