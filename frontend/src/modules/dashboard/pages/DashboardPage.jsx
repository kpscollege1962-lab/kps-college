import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import OfficeDashboard from '../components/OfficeDashboard'
import TeacherDashboard from '../components/TeacherDashboard'
import StudentDashboard from '../components/StudentDashboard'

// Same check as the server (GET /dashboard/office): whoever runs a campus.
const OFFICE = [['read', 'AttendanceReports'], ['read', 'FinanceReports'], ['manage', 'Exam'], ['read', 'EntryTest'], ['read', 'Student']]

// Home for every role: a row of figure tiles + ONE row of graphs.
// Office: their campus, or the whole school for School Admin / Super Admin without a Working campus.
// An account with an office role AND the teacher role (roles work together) sees the office
// dashboard, then its own classes under "My classes".
const NOT_OFFICE = [ROLES.TEACHER, ROLES.STUDENT, ROLES.GUARDIAN]

export default function DashboardPage() {
  const ability = useAbility(AbilityContext)
  const { activeRole, roleNames, hasRole } = useRoleContext()
  const { activeSession } = useSessionContext()
  const role = activeRole?.roleName
  const global = [ROLES.SUPER_ADMIN, ROLES.SCHOOL_ADMIN].includes(role)
  const scope = role === ROLES.SCHOOL_ADMIN || (global && !activeRole?.campusId) ? 'all' : activeRole?.campusId
  const isOffice = roleNames.some((r) => !NOT_OFFICE.includes(r)) && OFFICE.some(([a, s]) => ability.can(a, s)) && scope
  const isTeacher = hasRole(ROLES.TEACHER) && activeRole?.campusId

  let body
  if (role === ROLES.STUDENT) body = <StudentDashboard />
  else if (isOffice && isTeacher) {
    body = (
      <div className="space-y-6">
        <OfficeDashboard scope={scope} finance={ability.can('read', 'FinanceReports')} />
        <section className="space-y-3">
          <h2 className="text-base font-semibold">My classes</h2>
          <TeacherDashboard campusId={activeRole.campusId} />
        </section>
      </div>
    )
  }
  else if (isTeacher) body = <TeacherDashboard campusId={activeRole.campusId} />
  else if (isOffice) body = <OfficeDashboard scope={scope} finance={ability.can('read', 'FinanceReports')} />
  else {
    body = (
      <div className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
        Welcome. Use the menu on the left to get started.
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
        <p className="text-xs text-muted-foreground">
          {[activeSession?.name, scope === 'all' ? 'All campuses' : activeRole?.campusName].filter(Boolean).join(' — ')}
        </p>
      </div>
      {body}
    </div>
  )
}
