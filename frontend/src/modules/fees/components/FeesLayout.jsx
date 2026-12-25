import { NavLink, Outlet, useLocation } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useFeesScope } from '../hooks/useFeesScope'

// tabs that also work for both campuses together ("Both campuses")
const SCHOOL_TABS = ['challans', 'defaulters', 'collection', 'setup']

const TABS = [
  { path: 'collect',     label: 'Collect fee',  can: ['read', 'FeeChallan'] },
  { path: 'challans',    label: 'Challans',     can: ['read', 'FeeChallan'] },
  { path: 'defaulters',  label: 'Defaulters',   can: ['read', 'FeeReports'] },
  { path: 'concessions', label: 'Concessions',  can: ['read', 'FeeConcession'] },
  { path: 'student-fees', label: 'Student fees', can: ['read', 'FeeStructure'] },
  { path: 'collection',  label: 'Collection report', can: ['read', 'FeeReports'] },
  { path: 'clearance',   label: 'Clearance',    can: ['read', 'FeeClearance'] },
  { path: 'setup',       label: 'Fee setup',    can: ['read', 'FeeStructure'] },
]

// Accounts / finance → Fees: one page with tabs. Children get { campusId, sessionId, campuses } from
// the outlet context. Super Admin / School Admin pick a campus or "Both campuses" (campusId 'all':
// only the SCHOOL_TABS; the others ask for a campus).
export default function FeesLayout() {
  const ability = useAbility(AbilityContext)
  const { activeSession } = useSessionContext()
  const { campusId, canPick, campuses, pickCampus } = useFeesScope()
  const { search, pathname } = useLocation()
  const campusQuery = canPick && campusId ? `?campus=${campusId}` : ''
  const school = campusId === 'all'
  const tabs = TABS.filter((t) => ability.can(...t.can) && (!school || SCHOOL_TABS.includes(t.path)))
  const here = pathname.split('/').filter(Boolean).pop()
  const needsCampus = school && !SCHOOL_TABS.includes(here)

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
              <SelectValue>{(v) => (v === 'all' ? 'Both campuses' : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {campuses.length > 1 && <SelectItem value="all">Both campuses</SelectItem>}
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
      ) : needsCampus ? (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          This tab works one campus at a time: choose a campus above, or open Challans, Defaulters, Collection report or Fee setup for both campuses.
        </div>
      ) : (
        <Outlet context={{ campusId, sessionId: activeSession.id, sessionName: activeSession.name, campusQuery, search, campuses: [...campuses].sort((a, b) => a.id - b.id) }} />
      )}
    </div>
  )
}
