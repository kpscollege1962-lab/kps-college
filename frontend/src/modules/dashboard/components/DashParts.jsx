import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ChartCard, ChartEmpty, ColumnChart, SegmentedBar } from '@/components/charts/Charts'
import { attendanceParts, dayLabel, dayTitle, percent } from '../utils/dashFormat'

// Pieces shared by the Home dashboards. Every dashboard = a row of figure tiles + ONE row of graphs.

export function GraphRow({ children }) {
  return <div className="grid gap-4 lg:grid-cols-3">{children}</div>
}

export function DashLoading({ tiles = 4 }) {
  return (
    <div className="space-y-4">
      <div className={tiles > 4 ? 'grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6' : 'grid grid-cols-2 gap-2 lg:grid-cols-4'}>
        {Array.from({ length: tiles }, (_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
      </div>
      <GraphRow>{[0, 1, 2].map((i) => <Skeleton key={i} className="h-60 rounded-2xl" />)}</GraphRow>
    </div>
  )
}

export function DashError({ children }) {
  return <Alert variant="destructive"><AlertDescription>{children}</AlertDescription></Alert>
}

// One day's attendance split into present / late / leave / absent.
export function AttendanceSplitCard({ title, subtitle, attendance, empty, footer }) {
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {!attendance?.total ? <ChartEmpty>{empty}</ChartEmpty> : (
        <div className="space-y-3">
          <p className="text-3xl font-bold tabular-nums">
            {percent(attendance.presentRate)}
            <span className="ml-2 text-xs font-normal text-muted-foreground">in school (present + late) of {attendance.total}</span>
          </p>
          <SegmentedBar parts={attendanceParts(attendance)} />
        </div>
      )}
      {footer && <p className="mt-3 text-[11px] text-muted-foreground">{footer}</p>}
    </ChartCard>
  )
}

// The share in school on each of the last register days (0-100%).
export function AttendanceDaysCard({ title, subtitle, days, empty }) {
  const data = (days ?? []).map((d) => ({
    label: dayLabel(d.date),
    title: dayTitle(d.date),
    values: { rate: d.presentRate ?? 0 },
    d,
  }))
  return (
    <ChartCard title={title} subtitle={subtitle}>
      {data.length === 0 ? <ChartEmpty>{empty}</ChartEmpty> : (
        <ColumnChart
          data={data}
          series={[{ key: 'rate', name: 'In school', color: 'var(--viz-1)' }]}
          fixedMax={100}
          format={percent}
          axisFormat={(v) => `${v}%`}
          tooltipExtra={(x) => (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {x.d.present + x.d.late} of {x.d.total} · absent {x.d.absent}{x.d.leave ? ` · leave ${x.d.leave}` : ''}
            </p>
          )}
        />
      )}
    </ChartCard>
  )
}
