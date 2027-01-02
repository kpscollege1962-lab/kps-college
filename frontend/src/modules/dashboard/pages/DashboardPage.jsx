import { useAbility } from '@casl/react'
import LibraryHome from '@/modules/library/components/LibraryHome'
import AccountantHome from '../components/AccountantHome'
import { AbilityContext } from '@/casl/AbilityProvider'
import ROLES from '@/constants/roles'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import OfficeDashboard from '../components/OfficeDashboard'
import TeacherDashboard from '../components/TeacherDashboard'
import StudentDashboard from '../components/StudentDashboard'
import AnnouncementsBoard from '@/modules/requests/components/AnnouncementsBoard'
import WaitingCard from '@/modules/signatures/components/WaitingCard'
import MessagesToSend from '@/modules/messages/components/MessagesToSend'

// Same check as the server (GET /dashboard/office): whoever runs a campus.
const OFFICE = [['read', 'AttendanceReports'], ['read', 'FinanceReports'], ['manage', 'Exam'], ['read', 'EntryTest'], ['read', 'Student']]

// Home for every role: a row of figure tiles + ONE row of graphs.
// Office: their campus; Super Admin / School Admin: both campuses together (default) or one (filter).
// An account with an office role AND the teacher role (roles work together) sees the office
// dashboard, then its own classes under "My classes".
const NOT_OFFICE = [ROLES.TEACHER, ROLES.STUDENT, ROLES.GUARDIAN, ROLES.LIBRARIAN, ROLES.CHIEF_PROCTOR]
// an account whose office roles are only Accountant gets the Accountant's Home (fees, cash book)
const onlyAccountant = (names) => names.includes(ROLES.ACCOUNTANT) && names.every((r) => r === ROLES.ACCOUNTANT || NOT_OFFICE.includes(r))

export default function DashboardPage() {
  const ability = useAbility(AbilityContext)
  const { activeRole, roleNames, hasRole } = useRoleContext()
  const { activeSession } = useSessionContext()
  const role = activeRole?.roleName
  const campus = useCampusScope({ allowAll: true, defaultAll: true })
  const scope = campus.isAll ? 'all' : campus.campusId
  const isOffice = !onlyAccountant(roleNames) && roleNames.some((r) => !NOT_OFFICE.includes(r)) && OFFICE.some(([a, s]) => ability.can(a, s)) && scope
  const isTeacher = hasRole(ROLES.TEACHER) && activeRole?.campusId

  let body
  // a student's account is always the student's Home (a staff role on it would be a mistake)
  if (role === ROLES.STUDENT || hasRole(ROLES.STUDENT)) body = <StudentDashboard />
  else if (onlyAccountant(roleNames) && activeRole?.campusId) {
    body = (
      <div className="space-y-6">
        <AccountantHome campusId={activeRole.campusId} />
        {isTeacher && (
          <section className="space-y-3">
            <h2 className="text-base font-semibold">My classes</h2>
            <TeacherDashboard campusId={activeRole.campusId} />
          </section>
        )}
      </div>
    )
  }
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
  else if (hasRole(ROLES.LIBRARIAN) && activeRole?.campusId) body = <LibraryHome campusId={activeRole.campusId} />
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
      <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
        <p className="text-xs text-muted-foreground">
          {[activeSession?.name, scope === 'all' ? 'Both campuses' : campus.canPick ? campus.campusName(scope) : activeRole?.campusName].filter(Boolean).join(' — ')}
        </p>
      </div>
      {isOffice && <CampusFilter scope={campus} />}
      </div>
      {/* every account: the latest announcements (a student's Home lists them in its Notices part) */}
      {!(role === ROLES.STUDENT || hasRole(ROLES.STUDENT)) && <AnnouncementsBoard />}
      {/* DMCs / certificates waiting for my signature, issue or approval (step 54) */}
      {!(role === ROLES.STUDENT || hasRole(ROLES.STUDENT)) && <WaitingCard />}
      {/* WhatsApp messages to parents / staff waiting to be sent by hand */}
      {ability.can('send', 'Message') && scope && <MessagesToSend campusId={scope === 'all' ? null : scope} />}
      {body}
    </div>
  )
}
