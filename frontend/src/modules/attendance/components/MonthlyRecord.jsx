import { useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toLocalDateString } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { STATUSES, statusMeta } from '../utils/attendanceStatus'
import { getMonthlyService } from '../services/attendance.service'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import ReportTitle from '@/components/print/ReportTitle'

const LOW = 75 // attendance % below this is shown in red

const monthLabel = (m) => new Date(`${m}-01T00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
const shiftMonth = (m, n) => {
  const d = new Date(`${m}-01T00:00`)
  d.setMonth(d.getMonth() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const dayNo = (date) => Number(date.slice(8, 10))
const weekday = (date) => new Date(`${date}T00:00`).toLocaleDateString('en-GB', { weekday: 'short' })
const pct = (p) => (p === null || p === undefined ? '—' : `${p}%`)

// A class's attendance for one month (class page → Attendance → Monthly record): a column per day
// that has a register, the mark of every student, their totals and attendance % = (present + late)
// of the days marked. Days still in draft are marked. Month in the URL (?month=YYYY-MM).
export default function MonthlyRecord({ campusId, sectionId }) {
  const [params, setParams] = useSearchParams()
  const thisMonth = toLocalDateString().slice(0, 7)
  const raw = params.get('month')
  const month = raw && /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : thisMonth
  const setMonth = (m) => {
    const next = new URLSearchParams(params)
    if (m === thisMonth) next.delete('month')
    else next.set('month', m)
    setParams(next, { replace: true })
  }

  const key = campusId && sectionId ? `${campusId}|att-month|${sectionId}|${month}` : null
  const q = useFeeQuery(key, () => getMonthlyService(campusId, { sectionId, month }))
  const data = q.data
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)

  const firstMonth = data?.session?.startDate?.slice(0, 7)
  const lastMonth = [data?.session?.endDate?.slice(0, 7), thisMonth].filter(Boolean).sort()[0]
  const drafts = (data?.days ?? []).filter((d) => d.status !== 'submitted').length
  const sort = useTableSort(data?.students, {
    no: (st) => st.classNo, name: (st) => st.name, pct: (st) => st.percent,
    ...Object.fromEntries(STATUSES.map((x) => [x.value, (st) => st.totals[x.value] || 0])),
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="icon-sm" variant="outline" aria-label="Previous month"
          disabled={Boolean(firstMonth) && month <= firstMonth} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft /></Button>
        <span className="min-w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
        <Button type="button" size="icon-sm" variant="outline" aria-label="Next month"
          disabled={month >= lastMonth} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight /></Button>
        {month !== thisMonth && <Button type="button" size="sm" variant="ghost" onClick={() => setMonth(thisMonth)}>This month</Button>}
        {data?.days?.length > 0 && (
          <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={printer.printing}
            onClick={() => printer.print(<MonthlyPrint data={{ ...data, students: sort.rows }} titleUrl={branding.titleUrl} />, 'landscape')}>
            <Printer className="size-4" /> Print
          </Button>
        )}
      </div>

      {q.error ? <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
        : !data ? <Skeleton className="h-64 w-full rounded-2xl" />
          : !data.days.length ? (
            <div className="rounded-2xl border border-dashed border-border py-14 text-center text-sm text-muted-foreground">
              No attendance was taken in {monthLabel(month)}.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 text-sm">
                <Chip label="Days taken" value={data.days.length} />
                {STATUSES.map((s) => <Chip key={s.value} label={s.label} value={data.totals[s.value]} className={s.badge} />)}
                <Chip label="Class attendance" value={pct(data.percent)} strong />
                {drafts > 0 && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                    {drafts} day{drafts > 1 ? 's' : ''} not submitted (marked *)
                  </span>
                )}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-border bg-card">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <SortHead sort={sort} k="no" className="sticky left-0 z-10 w-8 min-w-8 bg-card px-2 py-2 text-left font-medium">No</SortHead>
                      <SortHead sort={sort} k="name" className="sticky left-8 z-10 min-w-44 bg-card px-2 py-2 text-left font-medium">Student</SortHead>
                      {data.days.map((d) => (
                        <th key={d.date} className={cn('min-w-8 border-l border-border px-1 py-1 text-center font-medium', d.status !== 'submitted' && 'bg-amber-50 dark:bg-amber-950/30')}
                          title={`${weekday(d.date)} ${d.date}${d.status !== 'submitted' ? ' (not submitted)' : ''}`}>
                          <span className="block text-sm font-semibold text-foreground">{dayNo(d.date)}{d.status !== 'submitted' ? '*' : ''}</span>
                          <span className="block text-[10px]">{weekday(d.date).slice(0, 2)}</span>
                        </th>
                      ))}
                      {STATUSES.map((s) => <SortHead key={s.value} sort={sort} k={s.value} className="border-l border-border px-1.5 py-2 text-center font-medium" title={s.label}>{s.short}</SortHead>)}
                      <SortHead sort={sort} k="pct" className="border-l border-border px-2 py-2 text-center font-medium">%</SortHead>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {sort.rows.map((st) => (
                      <tr key={st.studentId} className="hover:bg-muted/40">
                        <td className="sticky left-0 z-10 w-8 min-w-8 bg-card px-2 py-1.5 font-mono text-muted-foreground">{st.classNo}</td>
                        <td className="sticky left-8 z-10 bg-card px-2 py-1.5">
                          <span className="block font-medium text-foreground">{st.name}</span>
                          <span className="block text-[10px] text-muted-foreground">GR {st.grNo}</span>
                        </td>
                        {data.days.map((d) => {
                          const mark = st.marks[d.date]
                          const meta = mark ? statusMeta(mark.status) : null
                          return (
                            <td key={d.date} className="border-l border-border px-0.5 py-1 text-center" title={mark?.remarks ? `${meta?.label}: ${mark.remarks}` : meta?.label}>
                              {meta ? (
                                <span className={cn('inline-flex min-w-6 justify-center rounded px-1 py-0.5 text-[11px] font-semibold', meta.badge, mark.remarks && 'underline decoration-dotted')}>
                                  {meta.short}
                                </span>
                              ) : <span className="text-muted-foreground/50">·</span>}
                            </td>
                          )
                        })}
                        {STATUSES.map((s) => <td key={s.value} className="border-l border-border px-1.5 py-1 text-center tabular-nums">{st.totals[s.value] || ''}</td>)}
                        <td className={cn('border-l border-border px-2 py-1 text-center font-semibold tabular-nums', st.percent !== null && st.percent < LOW && 'text-red-600 dark:text-red-400')}>
                          {pct(st.percent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border text-muted-foreground">
                      <td className="sticky left-0 z-10 w-8 min-w-8 bg-card" />
                      <td className="sticky left-8 z-10 bg-card px-2 py-1.5 text-left font-medium">Present / absent</td>
                      {data.days.map((d) => (
                        <td key={d.date} className="border-l border-border px-0.5 py-1 text-center text-[10px] leading-tight">
                          <span className="block font-semibold text-foreground">{d.totals.present + d.totals.late}</span>
                          <span className="block text-red-600 dark:text-red-400">{d.totals.absent || ''}</span>
                        </td>
                      ))}
                      {STATUSES.map((s) => <td key={s.value} className="border-l border-border px-1.5 py-1 text-center font-semibold tabular-nums">{data.totals[s.value]}</td>)}
                      <td className="border-l border-border px-2 py-1 text-center font-semibold">{pct(data.percent)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">
                P present · A absent · L late · Lv leave. Attendance % = present + late of the days marked; below {LOW}% is red.
                A dotted mark has a reason (point at it to read it).
              </p>
            </>
          )}
      {printer.portal}
    </div>
  )
}

function Chip({ label, value, className, strong }) {
  return (
    <span className={cn('rounded-full bg-muted px-2.5 py-1 text-xs', className)}>
      {label}: <b className={strong ? 'text-sm' : ''}>{value}</b>
    </span>
  )
}

const cell = 'border border-black px-0.5 py-px text-center'

// Printed copy: A4 landscape, the campus letterhead, the same grid in black and white.
function MonthlyPrint({ data, titleUrl }) {
  return (
    <div className="fee-page report-print text-[11px] text-black">
      <ReportTitle titleUrl={titleUrl} maxHeight="18mm" className="mb-1" />
      <p className="text-center text-[13px] font-bold uppercase">
        Attendance record · <RichText text={classLabelText(data.class.className, data.class.sectionName)} ordinal /> · {monthLabel(data.month)}
      </p>
      <p className="mb-1.5 text-center text-[10px]">
        Session {data.session?.name ?? ''} · days taken {data.days.length} · class attendance {pct(data.percent)} · printed {new Date().toLocaleDateString('en-GB')}
      </p>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={cell}>No</th>
            <th className={`${cell} text-left`}>Student</th>
            {data.days.map((d) => <th key={d.date} className={cell}>{dayNo(d.date)}{d.status !== 'submitted' ? '*' : ''}<br />{weekday(d.date).slice(0, 2)}</th>)}
            {STATUSES.map((s) => <th key={s.value} className={cell}>{s.short}</th>)}
            <th className={cell}>%</th>
          </tr>
        </thead>
        <tbody>
          {data.students.map((st) => (
            <tr key={st.studentId}>
              <td className={cell}>{st.classNo}</td>
              <td className={`${cell} whitespace-nowrap text-left`}>{st.name}</td>
              {data.days.map((d) => <td key={d.date} className={cell}>{statusMeta(st.marks[d.date]?.status)?.short ?? ''}</td>)}
              {STATUSES.map((s) => <td key={s.value} className={cell}>{st.totals[s.value] || ''}</td>)}
              <td className={`${cell} font-bold`}>{pct(st.percent)}</td>
            </tr>
          ))}
          <tr>
            <td className={cell} />
            <td className={`${cell} text-left font-bold`}>Present (absent)</td>
            {data.days.map((d) => <td key={d.date} className={cell}>{d.totals.present + d.totals.late}{d.totals.absent ? ` (${d.totals.absent})` : ''}</td>)}
            {STATUSES.map((s) => <td key={s.value} className={`${cell} font-bold`}>{data.totals[s.value]}</td>)}
            <td className={`${cell} font-bold`}>{pct(data.percent)}</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-1 text-[8.5px]">P present · A absent · L late · Lv leave · * not submitted. Attendance % = present + late of the days marked.</p>
      <div className="mt-8 flex justify-between text-[10px]">
        <span className="w-48 border-t border-black pt-0.5 text-center">Form master</span>
        <span className="w-48 border-t border-black pt-0.5 text-center">Principal</span>
      </div>
    </div>
  )
}
