import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import NoticeCard from '@/modules/requests/components/NoticeCard'
import { myNoticesService } from '@/modules/requests/services/requests.service'
import { ChartCard, ChartEmpty, MeterList, SegmentedBar } from '@/components/charts/Charts'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { Stat } from '@/modules/finance/components/Bits'
import { longDate, rupees } from '@/modules/finance/utils/financeFormat'
import { studentDashboardService } from '../services/dashboard.service'
import { percent } from '../utils/dashFormat'
import { AttendanceSplitCard, DashError, DashLoading, GraphRow } from './DashParts'

// Home for a student: attendance this month, homework, fees, last result; graphs = the month's
// attendance, homework states, the last published result per subject.
export default function StudentDashboard() {
  const navigate = useNavigate()
  const q = useFeeQuery('student-dashboard', () => studentDashboardService())
  const notices = useFeeQuery('my-notices', () => myNoticesService())
  if (q.loading) return <DashLoading />
  if (q.error) return <DashError>{q.error}</DashError>
  const d = q.data
  if (!d) return null
  const { attendance: a, homework: h, fees, result } = d
  const hwTotal = h.todo + h.overdue + h.submitted + h.checked

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Attendance this month" value={percent(a.presentRate)} sub={a.total ? `in school ${a.present + a.late} of ${a.total} days` : 'no days marked yet'} />
        <Stat
          label="Homework to do" value={h.todo + h.overdue}
          sub={h.overdue ? `${h.overdue} not handed in on time` : h.dueToday ? `${h.dueToday} due today` : 'nothing late'}
          tone={h.overdue ? 'red' : null}
          onClick={() => navigate('/portal/my-homework')}
        />
        <Stat
          label="Fees owed" value={rupees(fees.owed)}
          sub={fees.owed ? `next due ${longDate(fees.nextDue)}` : 'nothing owed'}
          tone={fees.owed ? 'amber' : 'green'}
          onClick={() => navigate('/portal/my-fees')}
        />
        <Stat
          label="Last result" value={result ? percent(result.percent) : '–'}
          sub={result ? [result.grade && `grade ${result.grade}`, result.examName].filter(Boolean).join(' · ') : 'no result published yet'}
          tone={{ pass: 'green', fail: 'red' }[result?.result] ?? null}
          onClick={result ? () => navigate('/portal/my-exams') : undefined}
        />
      </div>

      <GraphRow>
        <AttendanceSplitCard title="My attendance" subtitle="This month" attendance={a} empty="No days marked yet this month." />

        <ChartCard title="My homework" subtitle="Last 30 days">
          {hwTotal === 0 ? <ChartEmpty>No homework in the last 30 days.</ChartEmpty> : (
            <SegmentedBar parts={[
              { key: 'checked', name: 'Checked', value: h.checked, color: 'var(--viz-good)' },
              { key: 'submitted', name: 'Handed in', value: h.submitted, color: 'var(--viz-1)' },
              { key: 'todo', name: 'To do', value: h.todo, color: 'var(--viz-neutral)' },
              { key: 'overdue', name: 'Late', value: h.overdue, color: 'var(--viz-crit)' },
            ]}
            />
          )}
        </ChartCard>

        <ChartCard title="Last result" subtitle={result ? `${result.examName}: marks per subject` : 'Marks per subject'}>
          {!result?.subjects?.length ? <ChartEmpty>No result published yet.</ChartEmpty> : (
            <MeterList
              limit={8}
              rows={result.subjects.map((s) => ({
                key: s.subject,
                label: s.subject,
                value: Number(s.marks ?? 0), max: Number(s.totalMarks ?? 0),
                display: s.marks == null ? '–' : `${s.marks}/${s.totalMarks}`,
                note: s.passed === false ? 'Fail' : null,
                color: s.passed === false ? 'var(--viz-crit)' : undefined,
                title: s.percent == null ? s.subject : `${s.subject}: ${percent(s.percent)}`,
              }))}
            />
          )}
        </ChartCard>
      </GraphRow>

      {/* school notices (newest important first) + quick requests */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold">Notices</h2>
          <Link to="/portal/announcements" className="text-xs text-primary hover:underline">All announcements</Link>
          <Link to="/portal/my-requests" className="text-xs text-primary hover:underline">My requests</Link>
          <div className="ml-auto flex gap-1">
            <Button type="button" size="xs" variant="outline" onClick={() => navigate('/portal/my-requests?kind=leave&new=1')}>Apply for leave</Button>
            <Button type="button" size="xs" variant="outline" onClick={() => navigate('/portal/my-requests?kind=document&new=1')}>Ask for a document</Button>
            <Button type="button" size="xs" variant="outline" onClick={() => navigate('/portal/my-requests?kind=complaint&new=1')}>Complaint</Button>
          </div>
        </div>
        {notices.data && !notices.data.notices.length && <p className="text-sm text-muted-foreground">No notices right now.</p>}
        <div className="grid gap-2 md:grid-cols-2">
          {(notices.data?.notices ?? []).slice(0, 4).map((n) => <NoticeCard key={n.id} notice={n} compact />)}
        </div>
      </section>
    </div>
  )
}
