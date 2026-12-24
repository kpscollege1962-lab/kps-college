import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { analysisService } from '../services/exams.service'
import { Empty } from '../components/Bits'

const tone = (pct) => (pct === null || pct === undefined ? '' : pct >= 80 ? 'text-emerald-700 dark:text-emerald-400' : pct < 50 ? 'text-red-600 dark:text-red-400' : '')

// Examination → Evaluation: how each class did in each subject (and each section with its
// teacher): appeared, absent, average, highest, lowest, pass %, grade spread. Printable.
export default function EvaluationPage() {
  const { campusId, exam, printer, branding } = useOutletContext()
  const [classId, setClassId] = useState('all')
  const q = useFeeQuery(exam ? `${campusId}|ana|${exam.id}|${classId}` : null,
    () => analysisService(campusId, exam.id, classId === 'all' ? {} : { classGroupId: classId }))
  const classes = (exam?.classes ?? []).filter((c) => c.papers.length)
  if (!exam) return null

  const print = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '281mm' }}>
      {branding.titleUrl && <img src={branding.titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '26mm' }} />}
      <h1 className="mb-2 text-center text-lg font-bold uppercase">Evaluation Report · {exam.name}</h1>
      <Tables data={q.data} printing />
    </div>,
    'landscape',
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={String(classId)} onValueChange={(v) => setClassId(v === 'all' ? 'all' : Number(v))}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name ?? '')} ordinal />)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
          </SelectContent>
        </Select>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!q.data?.classes?.length} onClick={print}>
          <Printer className="mr-1 size-3.5" />Print
        </Button>
      </div>
      {q.loading && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data?.mineOnly && <p className="text-xs text-muted-foreground">Your own subjects and sections: how your students did in the papers you teach.</p>}
      {q.data && !q.data.classes.length && <Empty>{q.data.mineOnly ? 'You teach none of the papers of this exam.' : 'No papers in this exam yet.'}</Empty>}
      {q.data && <Tables data={q.data} />}
    </div>
  )
}

function Tables({ data, printing = false }) {
  if (!data) return null
  const grades = data.gradeScale.map((g) => g.grade)
  const cell = printing ? 'border border-black px-1.5 py-0.5' : 'px-2 py-1.5'
  return (
    <div className={printing ? 'space-y-3' : 'space-y-4'}>
      {data.classes.map((c) => (
        <div key={c.classInfo.id} className={printing ? '' : 'overflow-hidden rounded-2xl border border-border bg-card'}>
          <div className={cn('flex flex-wrap items-baseline gap-x-4 gap-y-1', printing ? 'mb-1 text-sm' : 'border-b border-border px-4 py-2')}>
            <p className="font-semibold"><RichText text={classNameText(c.classInfo.name)} ordinal /> class</p>
            {c.summary && (
              <p className="text-xs">
                {c.summary.students} students · passed {c.summary.passed} · failed {c.summary.failed}
                {c.summary.pending ? ` · pending ${c.summary.pending}` : ''} · pass {c.summary.passPercent ?? '—'}% · average {c.summary.average ?? '—'}%
              </p>
            )}
          </div>
          <div className={printing ? '' : 'overflow-x-auto'}>
            <table className={cn('w-full', printing ? 'border-collapse text-[10px]' : 'text-sm')}>
              <thead>
                <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
                  {['Subject', 'Section / teacher', 'Appeared', 'Absent', 'Average', 'Highest', 'Lowest', 'Pass %', ...grades].map((h) => (
                    <th key={h} className={cn(cell, 'font-medium')}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className={printing ? '' : 'divide-y divide-border'}>
                {c.papers.map((p) => [
                  <tr key={p.id} className={printing ? 'font-semibold' : 'bg-muted/40 font-medium'}>
                    <td className={cell}>{p.subject} <span className="font-normal">/{p.totalMarks}</span></td>
                    <td className={cell}>All sections</td>
                    <td className={cell}>{p.appeared}</td>
                    <td className={cell}>{p.absent}</td>
                    <td className={cell}>{p.average ?? '—'}{p.averagePercent !== null ? ` (${p.averagePercent}%)` : ''}</td>
                    <td className={cell}>{p.highest ?? '—'}</td>
                    <td className={cell}>{p.lowest ?? '—'}</td>
                    <td className={cn(cell, !printing && tone(p.passPercent))}>{p.passPercent ?? '—'}</td>
                    {grades.map((g) => <td key={g} className={cell}>{p.grades[g] || ''}</td>)}
                  </tr>,
                  ...(p.sections.length > 1 || printing ? p.sections : []).map((s) => (
                    <tr key={`${p.id}-${s.sectionId}`}>
                      <td className={cell} />
                      <td className={cell}>{s.sectionName}{s.teachers.length ? <> · <RichText text={s.teachers.join(', ')} /></> : ''}</td>
                      <td className={cell}>{s.appeared}</td>
                      <td className={cell}>{s.absent}</td>
                      <td className={cell}>{s.average ?? '—'}{s.averagePercent !== null ? ` (${s.averagePercent}%)` : ''}</td>
                      <td className={cell}>{s.highest ?? '—'}</td>
                      <td className={cell}>{s.lowest ?? '—'}</td>
                      <td className={cn(cell, !printing && tone(s.passPercent))}>{s.passPercent ?? '—'}</td>
                      {grades.map((g) => <td key={g} className={cell}>{s.grades[g] || ''}</td>)}
                    </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  )
}
