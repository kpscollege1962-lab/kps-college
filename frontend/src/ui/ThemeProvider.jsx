import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { applyAppearance } from './appearance'

export default function ThemeProvider({ children }) {
  const theme = useSelector((state) => state.ui.theme)
  const style = useSelector((state) => state.ui.style)
  const palette = useSelector((state) => state.ui.palette)

  useEffect(() => {
    applyAppearance({ theme, style, palette })
  }, [theme, style, palette])

  return children
}
