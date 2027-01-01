import { useState } from 'react'
import { CalendarRange, X } from 'lucide-react'
import ROLES from '@/constants/roles'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'

// Two sessions may be ACTIVE together after a partial promotion (e.g. 9th held back in 2026,
// the promoted 8th sit in 2027's 9th). Office pages show the session of the sidebar switch;
// teachers' classes of both sessions show together, each marked with its session.
// Hidden for students / guardians, and for the rest of the day once closed.
const OPEN = ['active', 'closing']
const KEY = 'portal.twoSessions.hidden'
const localDay = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function TwoSessionsBanner() {
  const { sessions, activeSession } = useSessionContext()
  const { roleNames } = useRoleContext()
  const today = localDay()
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(KEY) === today } catch { return false }
  })

  const open = (sessions ?? []).filter((s) => OPEN.includes(s.status))
  const staff = roleNames.some((r) => r !== ROLES.STUDENT && r !== ROLES.GUARDIAN)
  if (hidden || open.length < 2 || !staff || !activeSession) return null

  const names = open.map((s) => s.name).join(' and ')
  const close = () => {
    try { localStorage.setItem(KEY, today) } catch { /* private mode */ }
    setHidden(true)
  }

  return (
    <div className="mb-4 flex items-start gap-3 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-950 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100 print:hidden">
      <CalendarRange className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="flex-1">
        <span className="font-semibold">Two sessions are running: {names}.</span>{' '}
        Office pages show <span className="font-semibold">{activeSession.name}</span> (change it with the session switch in the sidebar).
        A teacher&apos;s classes of both sessions show together, each marked with its session.
      </p>
      <button type="button" onClick={close} className="rounded p-0.5 hover:bg-sky-100 dark:hover:bg-sky-900" aria-label="Hide for today">
        <X className="size-4" />
      </button>
    </div>
  )
}
