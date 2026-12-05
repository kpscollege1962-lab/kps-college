import { Sun, Moon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppearance } from '@/ui/useAppearance'

// light / dark, saved on the person's account like the rest of Settings → Appearance
export default function ThemeToggle() {
  const { theme, change } = useAppearance()

  return (
    <Button variant="outline" size="icon" title={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={() => change({ theme: theme === 'dark' ? 'light' : 'dark' })}>
      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </Button>
  )
}
