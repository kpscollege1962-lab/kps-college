import { NavLink, Outlet } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFinanceCampus } from '../hooks/useFinanceCampus'

const TABS = [
  { path: 'accounts', label: 'Cash & bank', can: ['read', 'FinanceAccount'] },
  { path: 'expenses', label: 'Expenses', can: ['read', 'Expense'] },
  { path: 'payroll', label: 'Payroll', can: ['read', 'Payroll'] },
  { path: 'salaries', label: 'Salaries & advances', can: ['read', 'SalaryStructure'] },
  { path: 'reports', label: 'Profit & loss', can: ['read', 'FinanceReports'] },
]

// Accounts / finance (besides Fees): tabs over one campus, or (Super Admin / School Admin) all
// campuses together. Children get { campusId (a number or 'all'), allCampuses, campusQuery, canPick,
// brandCampusId (whose title prints on reports: the campus, the first campus for 'all') }:
// with 'all' they show every campus's rows (with the campus) and hide adding / approving.
export default function FinanceLayout() {
  const ability = useAbility(AbilityContext)
  const { campusId, canPick, campuses, pickCampus } = useFinanceCampus()
  const campusQuery = canPick && campusId ? `?campus=${campusId}` : ''
  const tabs = TABS.filter((t) => ability.can(...t.can))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Accounts &amp; finance</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Cash and bank, expenses, payroll, profit and loss</p>
        </div>
        {canPick && campuses.length > 0 && (
          <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
            <SelectTrigger className="h-8 w-48">
              <SelectValue>{(v) => (v === 'all' ? 'All campuses' : campuses.find((c) => String(c.id) === v)?.name ?? 'Campus')}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All campuses</SelectItem>
              {campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>
      <nav className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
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
      {!campusId
        ? <p className="text-sm text-muted-foreground">Choose a campus.</p>
        : (
          <>
            {campusId === 'all' && (
              <p className="rounded-lg bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                All campuses together (each row shows its campus). Choose one campus to add or change anything.
              </p>
            )}
            <Outlet context={{ campusId, allCampuses: campusId === 'all', campusQuery, canPick, brandCampusId: campusId === 'all' ? campuses[0]?.id : campusId }} />
          </>
        )}
    </div>
  )
}
