import { useOutletContext, useSearchParams } from 'react-router'
import { ArrowLeft, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import { listMyFormMasterClassesService } from '@/modules/my-classes/services/teacherWorkspace.service'
import { listClassesService } from '@/modules/classes/services/classes.service'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { sectionProgressService, studentProgressService } from '../services/examExtras.service'
import { Empty } from '../components/Bits'
import ProgressView, { Pct, Trend } from '../components/ProgressView'

// Examination → Progress reports (step 38): how each student did over the session's exams.
// The exam office / viewers: any class + section (also results not published yet); a form master
// (Period 1): their own class. Click a student = their own report (exams + subjects), printable.
// URL: `sec` = classGroupId-sectionId, `student` = enrollment id.
export default function ProgressPage() {
  const { campusId, can, printer, branding } = useOutletContext()
  const { activeSession } = useSessionContext()
  const office = can('read', 'ExamResults')
  const [params, setParams] = useSearchParams()
  const mine = useFeeQuery(!office && campusId ? `${campusId}|fm-classes` : null, () => listMyFormMasterClassesService(campusId))
  const all = useFeeQuery(office && campusId && activeSession?.id ? `${campusId}|${activeSession.id}|progress-classes` : null,
    () => listClassesService(campusId, { sessionId: activeSession.id, limit: 100 }))
  // office: every class of the campus (each named section, or the whole class when it has none)
  const options = office
    ? (all.data?.data ?? []).flatMap((c) => (c.sections?.length ? c.sections : [null]).map((s) => ({
      key: `${c.id}-${s?.id ?? 0}`, classGroupId: c.id, sectionId: s?.id ?? null, className: c.name, sectionName: s?.name ?? null, level: c.level,
    })))
    : (mine.data?.classes ?? [])
  const wanted = params.get('sec')
  const sec = options.find((o) => o.key === wanted) ?? options[0] ?? null
  const studentId = Number(params.get('student')) || null
  const set = (k, v) => { const n = new URLSearchParams(params); if (v) n.set(k, v); else n.delete(k); if (k === 'sec') n.delete('student'); setParams(n) }

  const q = useFeeQuery(sec && !studentId ? `${campusId}|progress|${sec.key}` : null,
    () => sectionProgressService(campusId, { classGroupId: sec.classGroupId, ...(sec.sectionId ? { sectionId: sec.sectionId } : {}) }))
  const one = useFeeQuery(studentId ? `${campusId}|progress-student|${studentId}` : null, () => studentProgressService(campusId, studentId))
  const exams = q.data?.exams ?? []
  const sort = useTableSort(q.data?.rows, {
    roll: (r) => r.rollNo, name: (r) => r.student.fullName, avg: (r) => r.average, trend: (r) => r.trend?.change,
    ...Object.fromEntries(exams.map((e) => [`e${e.id}`, (r) => r.results[e.id]?.percent])),
  })

  if (!office && mine.data && !options.length) return <Empty>Progress reports are for the form master of a class (Period 1) and the exam office.</Empty>

  const printStudent = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '194mm' }}>
      {branding.titleUrl && <img src={branding.titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '26mm' }} />}
      <h1 className="text-center text-lg font-bold uppercase">Progress report</h1>
      <p className="mb-3 text-center text-sm">
        <b>{one.data.student.fullName}</b> · {one.data.student.fatherName} · GR {one.data.student.grNo} · <RichText text={classLabelText(one.data.className, one.data.sectionName)} ordinal />
      </p>
      <ProgressView data={one.data} printing />
      <div className="mt-12 flex justify-between text-xs">{['Class teacher', 'Principal', "Parent's signature"].map((l) => <div key={l} className="w-40 border-t border-black pt-1 text-center">{l}</div>)}</div>
    </div>,
  )
  const printSection = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '281mm' }}>
      {branding.titleUrl && <img src={branding.titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '24mm' }} />}
      <h1 className="mb-2 text-center text-lg font-bold uppercase">Progress · <RichText text={classLabelText(sec.className, sec.sectionName)} ordinal /></h1>
      <SectionTable data={q.data} rows={sort.rows} printing />
    </div>,
    'landscape',
  )

  if (studentId) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={() => set('student', null)}><ArrowLeft className="mr-1 size-3.5" />Back to the class</Button>
          {one.data && <p className="font-semibold">{one.data.student.fullName} <span className="text-sm font-normal text-muted-foreground"><RichText text={classLabelText(one.data.className, one.data.sectionName)} ordinal /> · GR {one.data.student.grNo}</span></p>}
          <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!one.data} onClick={printStudent}><Printer className="mr-1 size-3.5" />Print</Button>
        </div>
        {one.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
        {one.error && <Alert variant="destructive"><AlertDescription>{one.error}</AlertDescription></Alert>}
        <ProgressView data={one.data} />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={sec?.key ?? ''} onValueChange={(v) => set('sec', v)}>
          <SelectTrigger className="h-8 w-48"><SelectValue>{() => (sec ? <RichText text={classLabelText(sec.className, sec.sectionName)} ordinal /> : 'Class')}</SelectValue></SelectTrigger>
          <SelectContent>{options.map((o) => <SelectItem key={o.key} value={o.key}><RichText text={classLabelText(o.className, o.sectionName)} ordinal /></SelectItem>)}</SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{office ? 'Exams with results this session (not yet published ones marked).' : 'Published results of your class this session.'} Click a student for their own report.</p>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!q.data?.rows?.length} onClick={printSection}><Printer className="mr-1 size-3.5" />Print</Button>
      </div>
      {(q.loading || mine.loading || all.loading) && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !exams.length && <Empty>No exam results for this class yet.</Empty>}
      {q.data && exams.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <SectionTable data={q.data} rows={sort.rows} sort={sort} onOpen={(r) => set('student', String(r.enrollmentId))} />
        </div>
      )}
    </div>
  )
}

function SectionTable({ data, rows, sort = null, printing = false, onOpen }) {
  const c = printing ? 'border border-black px-1.5 py-1' : 'px-3 py-2'
  return (
    <table className={printing ? 'w-full border-collapse text-xs' : 'w-full text-sm'}>
      <thead>
        <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
          <SortHead sort={sort} k="roll" className={`${c} text-left font-medium`}>Roll</SortHead>
          <SortHead sort={sort} k="name" className={`${c} text-left font-medium`}>Student</SortHead>
          {data.exams.map((e) => <SortHead key={e.id} sort={sort} k={`e${e.id}`} className={`${c} text-left font-medium`}>{e.name}{e.status !== 'published' ? ' *' : ''}</SortHead>)}
          <SortHead sort={sort} k="avg" className={`${c} text-left font-medium`}>Average</SortHead>
          <SortHead sort={sort} k="trend" className={`${c} text-left font-medium`}>Change</SortHead>
        </tr>
      </thead>
      <tbody className={printing ? '' : 'divide-y divide-border'}>
        {rows.map((r) => (
          <tr key={r.enrollmentId} className={onOpen ? 'cursor-pointer hover:bg-muted/40' : ''} onClick={onOpen ? () => onOpen(r) : undefined}>
            <td className={`${c} font-mono text-xs`}>{r.rollNo ?? ''}</td>
            <td className={c}><p className="font-medium">{r.student.fullName}</p><p className="text-xs opacity-70">{r.student.fatherName}</p></td>
            {data.exams.map((e) => {
              const x = r.results[e.id]
              return <td key={e.id} className={c}>{x ? <><Pct value={x.percent} /> {x.grade && <span className="text-xs font-semibold">{x.grade}</span>}</> : <span className="text-xs text-muted-foreground">—</span>}</td>
            })}
            <td className={`${c} font-semibold`}><Pct value={r.average} /></td>
            <td className={c}><Trend trend={r.trend} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
