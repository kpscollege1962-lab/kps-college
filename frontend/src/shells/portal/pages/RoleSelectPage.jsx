import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router'
import { Loader2, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import ThemeToggle from '@/components/ThemeToggle'
import APP_CONFIG from '@/lib/config'

// Route /portal/select-role (ContextGuard sends here when no workspace is open).
// There is no choosing any more: every role of the account at its campus opens together
// (one sidebar). A person with roles at both campuses changes campus in the sidebar.
export default function RoleSelectPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = location.state?.from?.pathname || '/portal'

  const { contexts, baseRole, openWorkspace } = useRoleContext()
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (baseRole?.merged) { navigate(redirectTo, { replace: true }); return }
    if (!contexts?.length) return
    let alive = true
    openWorkspace()
      .then(() => { if (alive) navigate(redirectTo, { replace: true }) })
      .catch((err) => { if (alive) setError(err?.message || 'Failed to open your workspace. Please try again.') })
    return () => { alive = false }
  }, [contexts, attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  const noRole = Array.isArray(contexts) && contexts.length === 0

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="flex items-center justify-between px-6 h-14 border-b border-border">
        <span className="text-sm font-semibold text-foreground tracking-tight">{APP_CONFIG.APP_NAME}</span>
        <ThemeToggle />
      </div>

      <div className="flex-1 flex items-center justify-center px-6 py-12">
        {error || noRole ? (
          <div className="flex max-w-sm flex-col items-center gap-3 text-center">
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {noRole ? 'This account has no role yet. Ask the school office.' : error}
            </div>
            {!noRole && (
              <Button type="button" variant="outline" size="sm" onClick={() => { setError(null); setAttempt((n) => n + 1) }}>
                Try again
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" />
            Opening your workspace…
          </div>
        )}
      </div>
    </div>
  )
}
