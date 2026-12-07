import { NavLink, Outlet, useMatch, useSearchParams } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'

// Portal → Cards & certificates (admins; Principal views): Templates, Issue cards, Issued, Printouts
// (which design the admit card / DMC / fee card / roll slip printouts use).
// Campus: the admin's own / Super Admin's Working campus, else picked (?campus= in the address).
export default function CardsLayout() {
  const ability = useAbility(AbilityContext)
  const designing = Boolean(useMatch('/portal/cards/templates/:templateId'))
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const [params] = useSearchParams()
  // a link inside the module that keeps the picked campus (+ extra query values)
  const withCampus = (path, extra = {}) => {
    const q = new URLSearchParams()
    if (canPick && params.get('campus')) q.set('campus', params.get('campus'))
    for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v))
    const text = q.toString()
    return text ? `${path}?${text}` : path
  }
  const canDesign = ability.can('update', 'CardTemplate')
  const canIssue = ability.can('create', 'CardIssue')
  const tabs = [
    { to: '/portal/cards', label: 'Templates', end: true },
    canIssue && { to: '/portal/cards/issue', label: 'Issue cards' },
    { to: '/portal/cards/issued', label: 'Issued' },
    { to: '/portal/cards/printouts', label: 'Printouts' },
  ].filter(Boolean)

  const context = { campusId, canDesign, canIssue, withCampus }
  // the designer takes the whole page (no header / tabs)
  if (designing) return campusId ? <Outlet context={context} /> : <p className="text-sm text-muted-foreground">Choose a campus.</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cards &amp; certificates</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Design ID cards and certificates and issue them, or design the admit cards, result cards, fee cards and roll number slips the software prints.</p>
        </div>
        {canPick && campuses.length > 0 && (
          <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
            <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue></SelectTrigger>
            <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>
      <nav className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={withCampus(t.to)}
            end={t.end}
            className={({ isActive }) => cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm',
              isActive ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      {campusId ? <Outlet context={context} /> : <p className="text-sm text-muted-foreground">Choose a campus.</p>}
    </div>
  )
}
