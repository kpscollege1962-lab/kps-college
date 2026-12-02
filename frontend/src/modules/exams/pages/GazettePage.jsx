import { useOutletContext } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { gazetteService } from '../services/exams.service'
import { RESULT, marksText, ordinal } from '../utils/examFormat'
import { Empty, Stat } from '../components/Bits'
import { GazettePrint } from '../components/PrintSheets'

// Examination → Gazette: the result of every class in one place (lowest class first): each class's
// pass %, toppers and its merit list. Prints as one booklet (a summary page, then a page per class).
export default function GazettePage() {
  const { campusId, exam, printer, branding } = useOutletContext()
  const q = useFeeQuery(exam ? `${campusId}|gazette|${exam.id}` : null, () => gazetteService(campusId, exam.id))
  const data = q.data
  if (!exam) return null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {data && (
          <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-5">
            <Stat label="Classes" value={data.totals.classes} />
            <Stat label="Students" value={data.totals.students} />
            <Stat label="Passed" value={data.totals.passed} tone="good" />
            <Stat label="Failed" value={data.totals.failed} tone={data.totals.failed ? 'bad' : null} />
            <Stat label="Pass %" value={data.totals.passPercent ?? '—'} />
          </div>
        )}
        <Button type="button" variant="outline" disabled={!data?.classes?.length}
          onClick={() => printer.print(<GazettePrint data={data} titleUrl={branding.titleUrl} />, 'landscape')}>
          <Printer className="mr-1.5 size-4" />Print gazette
        </Button>
      </div>
      {exam.status !== 'published' && <Alert><AlertDescription>The result is not published yet: this gazette is a preview.</AlertDescription></Alert>}
      {q.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {data && !data.classes.length && <Empty>No classes have papers in this exam.</Empty>}

      {data?.classes.map((k) => (
        <div key={k.classInfo.id} className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border px-4 py-2">
            <p className="font-semibold"><RichText text={classNameText(k.classInfo.name)} ordinal /> class</p>
            <p className="text-xs text-muted-foreground">
              {k.summary.students} students · passed {k.summary.passed} · failed {k.summary.failed}
              {k.summary.pending ? ` · pending ${k.summary.pending}` : ''} · pass {k.summary.passPercent ?? '—'}% · average {k.summary.average ?? '—'}%
            </p>
            {k.summary.top.length > 0 && (
              <p className="text-xs">
                {k.summary.top.map((t) => <span key={t.enrollmentId} className="mr-3"><b>{ordinal(t.position)}</b> <RichText text={t.name} /> ({t.percent}%)</span>)}
              </p>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  {['Pos.', 'Roll', 'Student', 'Section', 'Total', '%', 'Grade', 'Result'].map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {k.rows.map((r) => (
                  <tr key={r.enrollmentId}>
                    <td className="px-3 py-1.5 font-semibold">{r.classPosition ? ordinal(r.classPosition) : '—'}</td>
                    <td className="px-3 py-1.5 font-mono text-xs">{r.rollNo ?? ''}</td>
                    <td className="px-3 py-1.5"><p className="font-medium">{r.student.fullName}</p><p className="text-xs text-muted-foreground">{r.student.fatherName}</p></td>
                    <td className="px-3 py-1.5 text-xs">{r.sectionName}</td>
                    <td className="whitespace-nowrap px-3 py-1.5">{marksText(r.obtained)}/{r.max}</td>
                    <td className="px-3 py-1.5">{r.result === 'pending' ? '—' : r.percent}</td>
                    <td className="px-3 py-1.5 font-semibold">{r.grade ?? '—'}</td>
                    <td className={cn('px-3 py-1.5 font-semibold', RESULT[r.result].className)}>{RESULT[r.result].label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}
