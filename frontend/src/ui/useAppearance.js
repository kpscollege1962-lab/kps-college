import { useDispatch, useSelector } from 'react-redux'
import { toast } from 'sonner'
import { setAppearance } from './state/ui.slice'
import { normalizeAppearance } from './appearance'
import { saveMyAppearanceService } from '@/modules/account/services/account.service'

// The current look + change(patch): applied at once, and saved on the signed-in person's account
// so it follows them to any computer (a shared office computer switches look per person).
export const useAppearance = () => {
  const dispatch = useDispatch()
  const ui = useSelector((s) => s.ui)
  const signedIn = useSelector((s) => s.auth?.isAuthenticated)
  const current = normalizeAppearance(ui)
  const change = async (patch) => {
    const next = normalizeAppearance({ ...current, ...patch })
    dispatch(setAppearance(next))
    if (!signedIn) return
    const r = await saveMyAppearanceService(next)
    if (!r.success) toast.error(r.message || 'Your appearance could not be saved to your account')
  }
  return { ...current, change }
}
