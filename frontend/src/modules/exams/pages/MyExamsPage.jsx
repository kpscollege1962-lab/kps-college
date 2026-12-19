import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ExternalLink, FileText, Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { toLocalDateString } from '@/lib/dateUtils'
import { myExamsService, myResultService } from '../services/exams.service'
import { RESULT, dateRange, fileKindLabel, kindLabel, marksText, ordinal, shortDate, timeRange } from '../utils/examFormat'
import { Empty, StatusPill } from '../components/Bits'
import { AdmitCardsPrint, DmcPrint } from '../components/PrintSheets'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { admitCardData, resultCardData } from '@/modules/cards/utils/printoutData'

// Student → My exams: each exam of their class once the date sheet is out. Views (URL `view`, one
// per sidebar entry): date sheet (default), course articulation (what each paper covers), papers
// the school shared (model papers…), roll number + admit card + result (DMC) once published.
const VIEWS = [
  { value: 'schedule', label: 'Date sheet' },
  { value: 'syllabus', label: 'Course articulation' },
  { value: 'papers', label: 'Papers' },
  { value: 'results', label: 'Roll no. & DMC' },
]

export default function MyExamsPage() {
  const [params, setParams] = useSearchParams()
  const view = VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : 'schedule'
  const setView = (v) => { const n = new URLSearchParams(params); if (v === 'schedule') n.delete('view'); else n.set('view', v); setParams(n, { replace: true }) }
  const q = useFeeQuery('my-exams', () => myExamsService())
  const data = q.data
  const printer = usePrintJob()
  const branding = useSheetBranding(data?.campus?.id)
  // designs chosen in Cards & certificates → Printouts (null = built-in)
  const designs = { admit: usePrintDesign(data?.campus?.id, 'admit_card'), result: usePrintDesign(data?.campus?.id, 'result_card') }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My exams</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {data?.classInfo ? <>Class <RichText text={classLabelText(data.classInfo.className, data.classInfo.sectionName)} ordinal /> · </> : null}
          Date sheets, course articulation, papers, admit cards and results.
        </p>
      </div>
      <div className="flex flex-wrap gap-1">
        {VIEWS.map((v) => (
          <Button key={v.value} type="button" size="sm" variant={view === v.value ? 'default' : 'outline'} onClick={() => setView(v.value)}>{v.label}</Button>
        ))}
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {data && !data.exams.length && <Empty>No exams yet. The date sheet shows here once the school publishes it.</Empty>}
      {data?.exams.map((e) => <ExamCard key={`${e.id}-${view}`} view={view} exam={e} data={data} printer={printer} branding={branding} designs={designs} />)}
      {printer.portal}
    </div>
  )
}

function ExamCard({ view, exam, data, printer, branding, designs }) {
  // Roll no. & DMC view: the result opens by itself once published
  const [showResult, setShowResult] = useState(view === 'results')
  const today = toLocalDateString()
  const shared = exam.papers.flatMap((p) => p.files.map((f) => ({ ...f, subject: p.subject })))

  const printAdmitCard = () => {
    const candidate = {
      enrollmentId: 0,
      rollNo: exam.rollNo,
      classGroupId: data.classInfo.classGroupId,
      className: data.classInfo.className,
      sectionName: data.classInfo.sectionName,
      student: data.student,
    }
    if (designs.admit.design) {
      printer.print(<CardPrint design={designs.admit.design} cards={[{ key: exam.id, data: admitCardData(designs.admit.common, exam, candidate, exam.papers) }]} />)
      return
    }
    printer.print(
      <AdmitCardsPrint exam={exam} candidates={[candidate]} papersByClass={new Map([[data.classInfo.classGroupId, exam.papers]])} titleUrl={branding.titleUrl} />,
      'portrait',
    )
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">{exam.name} <StatusPill status={exam.status} /></p>
          <p className="text-xs text-muted-foreground">{kindLabel(exam.kind)} · {dateRange(exam.startDate, exam.endDate)}</p>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-border px-2.5 py-1 text-sm">Roll No. <b className="font-mono">{exam.rollNo ?? 'not given yet'}</b></span>
          <Button type="button" size="sm" variant="outline" onClick={printAdmitCard} disabled={!exam.rollNo}>
            <Printer className="mr-1 size-3.5" />Admit card
          </Button>
          {exam.resultPublished && (
            <Button type="button" size="sm" onClick={() => setShowResult((v) => !v)}>
              <FileText className="mr-1 size-3.5" />{showResult ? 'Hide result' : 'View result'}
            </Button>
          )}
        </div>
      </div>

      {exam.resultPublished && showResult && <MyResult examId={exam.id} printer={printer} branding={branding} design={designs.result} />}
      {view === 'results' && !exam.resultPublished && (
        <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">The result (DMC) shows here once the school publishes it.{exam.rollNo ? '' : ' Your roll number is not given yet.'}</p>
      )}

      {view === 'syllabus' && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                {['Subject', 'Chapters', 'Details'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {exam.papers.map((p) => (
                <tr key={p.id}>
                  <td className="px-3 py-2 align-top font-medium">{p.subject}</td>
                  <td className="px-3 py-2 align-top">
                    {p.syllabus?.chapters?.length
                      ? p.syllabus.chapters.map((c) => <span key={c.id} className="block">Ch. {c.number}: {c.title}</span>)
                      : <span className="text-muted-foreground">{p.syllabus ? '—' : 'not announced yet'}</span>}
                  </td>
                  <td className="px-3 py-2 align-top text-xs">
                    {p.syllabus?.details ? <span dir="auto" className="whitespace-pre-wrap"><RichText text={p.syllabus.details} /></span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {view === 'papers' && !shared.length && (
        <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">No papers shared for this exam yet (model papers, and question papers / answer keys after the paper).</p>
      )}

      {view === 'schedule' && <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              {['Date', 'Subject', 'Time', 'Total marks', 'Syllabus'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {exam.papers.map((p) => (
              <tr key={p.id} className={cn(p.date === today && 'bg-sky-50 dark:bg-sky-950/30', p.date && p.date < today && 'text-muted-foreground')}>
                <td className="whitespace-nowrap px-3 py-2">{shortDate(p.date)}{p.date === today && <span className="ml-1 text-xs font-semibold text-sky-700 dark:text-sky-400">today</span>}</td>
                <td className="px-3 py-2 font-medium">{p.subject}{p.note && <span className="block text-xs font-normal text-muted-foreground">{p.note}</span>}</td>
                <td className="whitespace-nowrap px-3 py-2">{timeRange(p.startTime, p.durationMinutes) || '—'}</td>
                <td className="px-3 py-2">{p.totalMarks}</td>
                <td className="px-3 py-2 text-xs">
                  {p.syllabus ? (
                    <>
                      {p.syllabus.chapters.map((c) => <span key={c.id} className="block">Ch. {c.number}: {c.title}</span>)}
                      {p.syllabus.details && <span dir="auto" className="block whitespace-pre-wrap text-muted-foreground"><RichText text={p.syllabus.details} /></span>}
                    </>
                  ) : <span className="text-muted-foreground">not announced yet</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}

      {(view === 'schedule' || view === 'papers') && shared.length > 0 && (
        <div className="space-y-1">
          <p className="text-sm font-medium">Papers from the school</p>
          <div className="flex flex-wrap gap-2">
            {shared.map((f) => (
              <a key={f.id} href={f.fileUrl} target="_blank" rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-sm text-primary hover:bg-muted">
                <ExternalLink className="size-3" />{f.subject} · {fileKindLabel(f.kind)}{f.note ? ` (${f.note})` : ''}
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function MyResult({ examId, printer, branding, design }) {
  const q = useFeeQuery(`my-result|${examId}`, () => myResultService(examId))
  if (q.loading) return <Skeleton className="h-40 w-full rounded-xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  const { exam, row, classInfo, classSize, sectionSize } = q.data
  const sheet = { card: q.data.card, policy: q.data.policy, declaredOn: q.data.declaredOn }
  const meta = RESULT[row.result]
  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Box label="Marks" value={`${marksText(row.obtained)} / ${row.max}`} />
        <Box label="Percentage" value={row.result === 'pending' ? '—' : `${row.percent}%`} />
        <Box label="Grade" value={row.grade ?? '—'} />
        <Box label="Position (section)" value={row.sectionPosition ? `${ordinal(row.sectionPosition)} of ${sectionSize}` : '—'} />
        <Box label="Result" value={<span className={meta.className}>{meta.label}</span>} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              {['Subject', 'Total', 'Pass', 'Obtained', 'Grade', ''].map((h, i) => <th key={i} className="px-2 py-1.5 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {row.subjects.map((s) => (
              <tr key={s.paperId}>
                <td className="px-2 py-1.5 font-medium">{s.subject}</td>
                <td className="px-2 py-1.5">{s.totalMarks}</td>
                <td className="px-2 py-1.5">{s.passMarks}</td>
                <td className={cn('px-2 py-1.5 font-semibold', s.passed === false && 'text-red-600 dark:text-red-400')}>
                  {s.attendance === 'absent' ? 'Absent' : s.attendance === 'exempt' ? 'Exempt' : marksText(s.marks) || '—'}
                </td>
                <td className="px-2 py-1.5">{s.grade ?? ''}</td>
                <td className="px-2 py-1.5 text-xs">
                  {s.passed === false ? 'Fail' : ''}
                  {s.answerSheetUrl && <a href={s.answerSheetUrl} target="_blank" rel="noreferrer" className="ml-2 text-primary hover:underline">Answer sheet</a>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {row.remarks && <p className="text-sm"><span className="text-muted-foreground">Remarks: </span>{row.remarks}</p>}
      <Button type="button" size="sm" variant="outline"
        onClick={() => printer.print(design.design
          ? <CardPrint design={design.design} cards={[{ key: row.enrollmentId ?? 0, data: resultCardData(design.common, exam, row, classInfo.name ?? classInfo.className, { class: classSize, section: sectionSize }, sheet) }]} />
          : <DmcPrint exam={exam} rows={[row]} classInfo={classInfo} titleUrl={branding.titleUrl} watermarkUrl={branding.watermarkUrl}
            sizesOf={() => ({ class: classSize, section: sectionSize })} sheetOf={() => sheet} />, 'portrait')}>
        <Printer className="mr-1 size-3.5" />Print DMC
      </Button>
    </div>
  )
}

function Box({ label, value }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-bold">{value}</p>
    </div>
  )
}
