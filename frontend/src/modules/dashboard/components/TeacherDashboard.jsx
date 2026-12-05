import { useNavigate } from 'react-router'
import { ChartCard, ChartEmpty, ColumnChart, MeterList } from '@/components/charts/Charts'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { Stat } from '@/modules/finance/components/Bits'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { teacherDashboardService } from '../services/dashboard.service'
import { dayLabel, dayTitle, percent } from '../utils/dashFormat'
import { AttendanceDaysCard, DashError, DashLoading, GraphRow } from './DashParts'

// Home for a teacher: today's periods, classes, hand-ins to check, form class; graphs = work posted
// (last two weeks), homework hand-ins per class + subject, the form class's attendance.
export default function TeacherDashboard({ campusId }) {
  const navigate = useNavigate()
  const q = useFeeQuery(campusId ? `teacher|${campusId}` : null, () => teacherDashboardService(campusId))
  if (q.loading) return <DashLoading />
  if (q.error) return <DashError>{q.error}</DashError>
  const d = q.data
  if (!d) return null
  const form = d.formClass
  const posted = d.posted.map((p) => ({
    label: dayLabel(p.date).split(' ')[0],
    title: dayTitle(p.date),
    values: { classwork: p.classwork, homework: p.homework },
  }))
  const anyPosted = d.posted.some((p) => p.classwork || p.homework)
  const toMyClasses = () => navigate('/portal/my-classes')

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Stat label="Periods today" value={d.periodsToday} sub="including any rota cover" onClick={toMyClasses} />
        <Stat label="My classes" value={d.classes} sub="class + section" onClick={toMyClasses} />
        <Stat label="Hand-ins to check" value={d.toCheck} tone={d.toCheck ? 'amber' : null} sub={d.toCheck ? 'homework handed in, not checked' : 'all checked'} onClick={toMyClasses} />
        <Stat
          label="Form master of"
          value={form ? <RichText text={classLabelText(form.className, form.sectionName)} ordinal /> : '–'}
          sub={form ? 'you take attendance' : 'no Period 1 class'}
          onClick={form ? () => navigate(`/portal/my-classes/${form.classGroupId}/${form.sectionId}`) : undefined}
        />
      </div>

      <GraphRow>
        <ChartCard title="Work posted" subtitle="Classwork and homework, last two weeks (by assigned day)">
          {!anyPosted ? <ChartEmpty>Nothing posted in the last two weeks.</ChartEmpty> : (
            <ColumnChart
              data={posted}
              stacked
              series={[{ key: 'classwork', name: 'Classwork', color: 'var(--viz-1)' }, { key: 'homework', name: 'Homework', color: 'var(--viz-2)' }]}
            />
          )}
        </ChartCard>

        <ChartCard title="Homework hand-ins" subtitle="Handed in of expected, last two weeks">
          {d.handIns.length === 0 ? <ChartEmpty>No homework given in the last two weeks.</ChartEmpty> : (
            <MeterList
              limit={7}
              rows={d.handIns.map((h) => ({
                key: h.key,
                label: <><RichText text={classLabelText(h.className, h.sectionName)} ordinal /> <span className="text-muted-foreground">· {h.subject}</span></>,
                title: `${h.handedIn} of ${h.expected} handed in`,
                value: h.handedIn, max: h.expected,
                display: percent(h.rate),
                note: `${h.handedIn}/${h.expected}`,
              }))}
            />
          )}
        </ChartCard>

        {form ? (
          <AttendanceDaysCard
            title="Form class attendance"
            subtitle={<RichText text={`${classLabelText(form.className, form.sectionName)}, last register days`} ordinal />}
            days={d.formAttendance}
            empty="No submitted registers yet."
          />
        ) : (
          <ChartCard title="Form class attendance" subtitle="Only for the Period 1 teacher of a class">
            <ChartEmpty>You are not the form master of any class.</ChartEmpty>
          </ChartCard>
        )}
      </GraphRow>
    </div>
  )
}
