import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import FinanceDashboard from '@/modules/finance/components/FinanceDashboard'
import MyHomeworkCard from '@/modules/my-homework/components/MyHomeworkCard'

// Home. The office (whoever can read finance reports) sees the school's money at a glance: their
// campus, or the whole school for School Admin / Super Admin without a Working campus.
export default function DashboardPage() {
  const ability = useAbility(AbilityContext)
  const { activeRole } = useRoleContext()
  const { activeSession } = useSessionContext()
  const global = [ROLES.SUPER_ADMIN, ROLES.SCHOOL_ADMIN].includes(activeRole?.roleName)
  const scope = activeRole?.roleName === ROLES.SCHOOL_ADMIN || (global && !activeRole?.campusId) ? 'all' : activeRole?.campusId
  const showFinance = ability.can('read', 'FinanceReports') && scope

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
        <p className="text-xs text-muted-foreground">
          {[activeSession?.name, scope === 'all' ? 'All campuses' : activeRole?.campusName].filter(Boolean).join(' — ')}
        </p>
      </div>
      {showFinance && <FinanceDashboard scope={scope} />}
      {!showFinance && activeRole?.roleName === ROLES.STUDENT && <MyHomeworkCard />}
      {!showFinance && activeRole?.roleName !== ROLES.STUDENT && (
        <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Welcome. Use the menu on the left to get started.
        </div>
      )}
    </div>
  )
}
