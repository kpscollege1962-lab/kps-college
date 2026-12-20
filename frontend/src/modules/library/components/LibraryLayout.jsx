import { NavLink, Outlet } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'

// Library. The Librarian and the higher authority (Campus Admin, Super Admin, School Admin: anyone
// who can update Library) do the work: Desk (issue / return), Books (catalogue + copies), Loans,
// Fines (collect), Rules; admins also waive fines. The Principal oversees: Summary first, the other
// tabs view only, no Desk.
const TABS = [
  { path: 'desk', label: 'Desk', write: true },
  { path: 'books', label: 'Books & stock' },
  { path: 'loans', label: 'Loans' },
  { path: 'fines', label: 'Fines' },
  { path: 'summary', label: 'Summary' },
  { path: 'rules', label: 'Rules' },
]

export default function LibraryLayout() {
  const scope = useCampusScope()
  const ability = useAbility(AbilityContext)
  // the librarian and the admins run the library; read-only roles (Principal) only look
  const canWrite = ability.can('update', 'Library')
  const canWaive = ability.can('waiveFine', 'Library')
  // the rules (loan days, limits, fines) are school policy: admins set them too
  const canSetRules = ability.can('update', 'Library')
  const tabs = canWrite ? TABS : [TABS.find((t) => t.path === 'summary'), ...TABS.filter((t) => !t.write && t.path !== 'summary')]
  const query = scope.canPick && scope.campusId ? `?campus=${scope.campusId}` : ''
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Library</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{canWrite
            ? 'Books and stock, lending to students and staff, returns, fines and the library record.'
            : 'The library record of the campus: stock, books lent, overdue books and fines (view only).'}</p>
        </div>
        <CampusFilter scope={scope} />
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => (
          <NavLink key={t.path} to={`${t.path}${query}`}
            className={({ isActive }) => cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm', isActive ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      {!scope.campusId ? <p className="text-sm text-muted-foreground">Loading campuses…</p>
        : <div key={scope.campusId}><Outlet context={{ campusId: scope.campusId, canWrite, canWaive, canSetRules }} /></div>}
    </div>
  )
}
