import { NavLink, Outlet, useLocation } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { cn } from '@/lib/utils'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'

// Discipline (Chief Proctor): the rules and regulations (everyone reads), the disciplinary records on
// students' profiles (Chief Proctor adds; office and PRO read; the student reads their own: "My
// disciplinary record"), the discipline clearance for the SLC. One campus at a time (`?campus=` for
// the global accounts).
export default function DisciplineLayout() {
  const scope = useCampusScope()
  const ability = useAbility(AbilityContext)
  const { search } = useLocation()
  const { hasRole } = useRoleContext()
  const tabs = [
    { to: 'rules', label: 'Rules & regulations', show: true },
    { to: 'mine', label: 'My disciplinary record', show: hasRole(ROLES.STUDENT) },
    { to: 'records', label: 'Disciplinary records', show: ability.can('read', 'DisciplineRecord') },
    { to: 'clearance', label: 'Discipline clearance (SLC)', show: ability.can('read', 'DisciplineClearance') },
  ].filter((t) => t.show)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tabs.length > 1 ? 'Discipline' : 'Rules & regulations'}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {tabs.length > 1 ? 'The school’s rules, disciplinary records on students’ profiles, and the discipline clearance before the leaving certificate.' : 'The school’s disciplinary rules and regulations.'}
          </p>
        </div>
        <CampusFilter scope={scope} />
      </div>
      {tabs.length > 1 && (
        <nav className="flex flex-wrap gap-1 border-b border-border">
          {tabs.map((t) => (
            <NavLink key={t.to} to={{ pathname: t.to, search }}
              className={({ isActive }) => cn('-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                isActive ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground')}>
              {t.label}
            </NavLink>
          ))}
        </nav>
      )}
      {!scope.campusId
        ? <p className="text-sm text-muted-foreground">Loading campuses…</p>
        : <Outlet key={scope.campusId} context={{ campusId: scope.campusId, campusName: scope.campusName?.(scope.campusId) }} />}
    </div>
  )
}
