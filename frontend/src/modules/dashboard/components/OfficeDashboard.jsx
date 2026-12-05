import { useNavigate } from 'react-router'
import { ChartCard, ChartEmpty, MeterList } from '@/components/charts/Charts'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { Stat } from '@/modules/finance/components/Bits'
import { financeDashboardService } from '@/modules/finance/services/finance.service'
import { FinanceNotes, FinanceTiles, FinanceTrendCard, LatestReceipts } from '@/modules/finance/components/FinanceDashboard'
import { officeDashboardService } from '../services/dashboard.service'
import { LEVEL_LABEL } from '../utils/dashFormat'
import { AttendanceDaysCard, AttendanceSplitCard, DashError, DashLoading, GraphRow } from './DashParts'

// Home for the office (Super Admin, School Admin, Campus Admin, Principal, Accountant, Exam
// Controller, Receptionist). `scope` = a campus id or 'all'. With finance: the money tiles, then
// income / costs, today's attendance and the last register days; without: school tiles, attendance
// and students per level.
export default function OfficeDashboard({ scope, finance }) {
  const navigate = useNavigate()
  const office = useFeeQuery(scope ? `office|${scope}` : null, () => officeDashboardService(scope))
  const money = useFeeQuery(finance && scope ? `dash|${scope}` : null, () => financeDashboardService(scope))

  if (office.loading || money.loading) return <DashLoading tiles={finance ? 6 : 4} />
  if (office.error) return <DashError>{office.error}</DashError>
  const o = office.data
  const f = money.data
  if (!o) return null
  const a = o.attendance
  const notSubmitted = Math.max(0, a.sections - a.submitted)

  const todayCard = (
    <AttendanceSplitCard
      title="Attendance today"
      subtitle={`${o.students} students · ${o.staff} staff`}
      attendance={a}
      empty="No class register has been marked yet today."
      footer={`${a.submitted} of ${a.sections} class registers submitted${a.started > a.submitted ? ` · ${a.started - a.submitted} still being marked` : ''}`}
    />
  )
  const daysCard = (
    <AttendanceDaysCard
      title="Attendance, last register days"
      subtitle="Share of students in school (present + late)"
      days={o.attendanceDays}
      empty="No submitted registers in the last weeks."
    />
  )

  return (
    <div className="space-y-4">
      {finance && money.error && <DashError>{money.error}</DashError>}
      {finance && f ? <FinanceTiles d={f} /> : (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          <Stat label="Students" value={o.students} sub="enrolled this session" />
          <Stat label="Staff" value={o.staff} />
          <Stat label="Registers today" value={`${a.submitted} / ${a.sections}`} sub={notSubmitted ? `${notSubmitted} not submitted` : 'all submitted'} tone={a.sections && !notSubmitted ? 'green' : null} onClick={() => navigate('/portal/attendance')} />
          <Stat label="Absent today" value={a.absent} sub={a.late || a.leave ? `late ${a.late} · leave ${a.leave}` : null} tone={a.absent ? 'red' : null} onClick={() => navigate('/portal/attendance?tab=absentees')} />
        </div>
      )}
      {finance && f && <FinanceNotes d={f} />}

      <GraphRow>
        {finance && f ? <FinanceTrendCard d={f} /> : null}
        {todayCard}
        {daysCard}
        {!(finance && f) && (
          <ChartCard title="Students by level" subtitle="Enrolled this session">
            {o.byLevel.length === 0 ? <ChartEmpty>No students enrolled.</ChartEmpty> : (
              <MeterList
                rows={o.byLevel.map((l) => ({
                  key: l.level, label: LEVEL_LABEL[l.level] ?? l.level ?? 'Other',
                  value: l.count, max: Math.max(...o.byLevel.map((x) => x.count)), display: l.count,
                }))}
              />
            )}
          </ChartCard>
        )}
      </GraphRow>

      {finance && f && <LatestReceipts d={f} />}
    </div>
  )
}
