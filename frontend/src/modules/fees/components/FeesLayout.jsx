import { NavLink, Outlet, useLocation } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useFeeCampus } from '../hooks/useFeeCampus'

const TABS = [
  { path: 'collect',     label: 'Collect fee',  can: ['read', 'FeeChallan'] },
  { path: 'challans',    label: 'Challans',     can: ['read', 'FeeChallan'] },
  { path: 'defaulters',  label: 'Defaulters',   can: ['read', 'FeeReports'] },
  { path: 'concessions', label: 'Concessions',  can: ['read', 'FeeConcession'] },
  { path: 'collection',  label: 'Collection report', can: ['read', 'FeeReports'] },
  { path: 'setup',       label: 'Fee setup',    can: ['read', 'FeeStructure'] },
]

// Accounts / finance → Fees: one page with tabs. Children get { campusId, sessionId } from the
// outlet context. The campus picker shows for School Admin (and Super Admin without a Working campus).
export default function FeesLayout() {
  const ability = useAbility(AbilityContext)
  const { activeSession } = useSessionContext()
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const { search } = useLocation()
  const campusQuery = canPick && campusId ? `?campus=${campusId}` : ''
  const tabs = TABS.filter((t) => ability.can(...t.can))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fees</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Challans, collection, concessions and defaulters{activeSession ? ` · ${activeSession.name}` : ''}</p>
        </div>
        {canPick && campuses.length > 0 && (
          <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
            <SelectTrigger className="h-8 w-48">
              <SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => (
          <NavLink
            key={t.path}
            to={`${t.path}${campusQuery}`}
            className={({ isActive }) => cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm',
              isActive ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </NavLink>
        ))}
      </nav>

      {!campusId || !activeSession?.id ? (
        <p className="text-sm text-muted-foreground">{!campusId ? 'Choose a campus.' : 'Choose an academic session.'}</p>
      ) : (
        <Outlet context={{ campusId, sessionId: activeSession.id, campusQuery, search }} />
      )}
    </div>
  )
}
