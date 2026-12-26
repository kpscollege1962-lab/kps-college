import { useEffect, useState } from 'react'
import { Coffee, Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { myTimetableService } from '../api/myTimetable.api'

// Student → My timetable: their own class + section only. One row per period (the same every
// weekday), times for Monday–Thursday / Saturday and for Friday, the subject and teacher; the
// class's break is its own row. Today's current period is marked.

const t12 = (hhmm) => {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
const span = (a, b) => (a ? `${t12(a)} – ${t12(b)}` : '–')
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
const toMin = (hhmm) => (hhmm ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) : null)

// rows to show: assembly, each period's lesson, and the break (before / after its lesson)
const rowsOf = (periods) => periods.flatMap((p) => {
  const lesson = {
    key: `p${p.periodId}`, kind: p.isAssembly ? 'assembly' : 'lesson',
    title: p.isAssembly ? 'Assembly' : `Period ${p.periodNumber}`,
    subject: p.isAssembly ? null : (p.subjects.join(' / ') || p.label || null),
    teacher: p.teachers.join(' / '),
    full: p.fullDay && [p.fullDay.lessonStart, p.fullDay.lessonEnd], half: p.halfDay && [p.halfDay.lessonStart, p.halfDay.lessonEnd],
  }
  if (!p.fullDay?.breakStart && !p.halfDay?.breakStart) return [lesson]
  const brk = {
    key: `b${p.periodId}`, kind: 'break', title: 'Break', subject: null, teacher: '',
    full: p.fullDay?.breakStart ? [p.fullDay.breakStart, p.fullDay.breakEnd] : null,
    half: p.halfDay?.breakStart ? [p.halfDay.breakStart, p.halfDay.breakEnd] : null,
  }
  return p.breakPosition === 'before' ? [brk, lesson] : [lesson, brk]
})

export default function MyTimetablePage() {
  const q = useFeeQuery('my-timetable', () => myTimetableService())
  const d = q.data
  const printer = usePrintJob()
  const branding = useSheetBranding(d?.campus?.id, Boolean(d?.campus?.id))
  // re-render every minute so "now" moves
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(id) }, [])

  const day = new Date().getDay() // 0 Sunday, 5 Friday
  const todayKey = day === 0 ? null : day === 5 ? 'half' : 'full'
  const now = nowMin()
  const rows = d ? rowsOf(d.periods) : []
  const isNow = (r) => {
    const w = todayKey && r[todayKey]
    return Boolean(w && w[0] && toMin(w[0]) <= now && now < toMin(w[1]))
  }
  const classText = d ? classLabelText(d.class.className, d.class.sectionName) : ''

  const table = (forPrint) => (
    <table className={cn('w-full', forPrint ? 'border-collapse text-[11px] text-black' : 'text-sm')}>
      <thead>
        <tr className={cn('text-left', !forPrint && 'border-b border-border text-xs text-muted-foreground')}>
          {['', 'Monday – Thursday, Saturday', 'Friday', 'Subject', 'Teacher'].map((h, i) => (
            <th key={i} className={cn('px-3 py-2 font-medium', forPrint && 'border border-black px-2 py-1')}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody className={forPrint ? '' : 'divide-y divide-border'}>
        {rows.map((r) => {
          const live = !forPrint && isNow(r)
          const cell = cn('px-3 py-2', forPrint && 'border border-black px-2 py-1')
          return (
            <tr key={r.key} className={cn(
              !forPrint && r.kind === 'break' && 'bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200',
              !forPrint && r.kind === 'assembly' && 'text-muted-foreground',
              live && 'bg-primary/10 font-medium',
            )}>
              <td className={cn(cell, 'whitespace-nowrap font-medium')}>
                {r.kind === 'break' && !forPrint ? <span className="inline-flex items-center gap-1"><Coffee className="size-3.5" />Break</span> : r.title}
                {live && <span className="ml-2 rounded-full bg-primary px-1.5 py-px text-[10px] text-primary-foreground">Now</span>}
              </td>
              <td className={cn(cell, 'whitespace-nowrap tabular-nums')}>{r.full ? span(...r.full) : '–'}</td>
              <td className={cn(cell, 'whitespace-nowrap tabular-nums')}>{r.half ? span(...r.half) : '–'}</td>
              <td className={cell}>{r.kind === 'lesson' ? (r.subject ?? <span className={forPrint ? '' : 'text-muted-foreground'}>Free</span>) : ''}</td>
              <td className={cell}>{r.teacher}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My timetable</h1>
          {d && <p className="mt-0.5 text-sm text-muted-foreground">Class <RichText text={classText} ordinal /> · {d.campus.name} · the same every weekday (Friday has its own times)</p>}
        </div>
        <Button type="button" size="sm" variant="outline" disabled={!d || printer.printing}
          onClick={() => printer.print(
            <div className="fee-page space-y-2 text-black">
              {branding.titleUrl ? <img src={branding.titleUrl} alt="" className="mb-1 w-full object-contain" style={{ maxHeight: '18mm' }} /> : null}
              <h2 className="text-base font-bold">Timetable · Class {classText}{d?.temp ? ` · today: ${d.temp.title}` : ''}</h2>
              {table(true)}
            </div>,
            'portrait',
          )}>
          <Printer className="mr-1.5 size-3.5" />Print
        </Button>
      </div>
      {d?.temp && (
        <Alert><AlertDescription>
          Today the school follows a temporary timetable: <b>{d.temp.title}</b>{d.temp.reason ? ` (${d.temp.reason})` : ''}. The periods below are for today.
        </AlertDescription></Alert>
      )}
      {q.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {d && !rows.length && <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">The timetable is not ready yet.</div>}
      {rows.length > 0 && <div className="overflow-x-auto rounded-2xl border border-border bg-card">{table(false)}</div>}
      {printer.portal}
    </div>
  )
}
