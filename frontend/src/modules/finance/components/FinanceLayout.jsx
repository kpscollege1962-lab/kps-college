import { NavLink, Outlet } from 'react-router'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'

const TABS = [
  { path: 'accounts', label: 'Cash & bank', can: ['read', 'FinanceAccount'] },
  { path: 'expenses', label: 'Expenses', can: ['read', 'Expense'] },
  { path: 'payroll', label: 'Payroll', can: ['read', 'Payroll'] },
  { path: 'salaries', label: 'Salaries & advances', can: ['read', 'SalaryStructure'] },
  { path: 'reports', label: 'Profit & loss', can: ['read', 'FinanceReports'] },
]

// Accounts / finance (besides Fees): tabs over one campus. The campus picker shows for School Admin
// and Super Admin without a Working campus. Children get { campusId, campusQuery, canPick }.
export default function FinanceLayout() {
  const ability = useAbility(AbilityContext)
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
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
              <SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue>
            </SelectTrigger>
            <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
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
      {!campusId
        ? <p className="text-sm text-muted-foreground">Choose a campus.</p>
        : <Outlet context={{ campusId, campusQuery, canPick }} />}
    </div>
  )
}
