import { useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FileText, Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { useMyFormMasterClasses } from '@/modules/my-classes/hooks/useMyFormMasterClasses'
import { resultsService, saveRemarksService } from '../services/exams.service'
import { RESULT, cellText, marksText, ordinal } from '../utils/examFormat'
import { Empty, Stat } from '../components/Bits'
import { DmcPrint, ResultSheetPrint } from '../components/PrintSheets'
import OverallPolicy from '../components/OverallPolicy'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { resultCardData } from '@/modules/cards/utils/printoutData'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

// Examination → Results & DMCs: the result sheet of a class (or one section): every subject's
// marks, total, %, grade, positions and pass / fail; the form master's remarks; printing of the
// result sheet and the DMCs. The office sees every class; a teacher only the class they are form
// master of. URL: class, section.
export default function ResultsPage() {
  const { campusId, exam, exams, can, printer, branding, reloadExam } = useOutletContext()
  // the result card design chosen in Cards & certificates → Printouts (null = built-in DMC)
  const resultTpl = usePrintDesign(campusId, 'result_card')
  const office = can('read', 'ExamResults')
  const [params, setParams] = useSearchParams()
  const fm = useMyFormMasterClasses(office ? null : campusId)

  // What can be picked: office = classes with papers (+ sections); teacher = form master classes.
  const options = useMemo(() => {
    if (office) {
      return (exam?.classes ?? []).filter((c) => c.papers.length).map((c) => ({ classGroupId: c.id, name: c.name, sections: c.sections }))
    }
    const m = new Map()
    for (const c of fm.classes) {
      if (!(exam?.classes ?? []).some((x) => x.id === c.classGroupId && x.papers.length)) continue
      if (!m.has(c.classGroupId)) m.set(c.classGroupId, { classGroupId: c.classGroupId, name: c.className, sections: [] })
      m.get(c.classGroupId).sections.push({ id: c.sectionId, name: c.sectionName })
    }
    return [...m.values()]
  }, [office, exam, fm.classes])

  const classId = options.some((o) => o.classGroupId === Number(params.get('class'))) ? Number(params.get('class')) : options[0]?.classGroupId ?? null
  const cls = options.find((o) => o.classGroupId === classId)
  const sectionParam = Number(params.get('section')) || null
  const sectionId = cls?.sections.some((s) => s.id === sectionParam) ? sectionParam : office ? null : cls?.sections[0]?.id ?? null

  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, String(v)); else next.delete(k) }
    setParams(next, { replace: true })
  }
  const key = exam && classId ? `${campusId}|res|${exam.id}|${classId}|${sectionId ?? 'all'}` : null
  const q = useFeeQuery(key, () => resultsService(campusId, exam.id, { classGroupId: classId, ...(sectionId ? { sectionId } : {}) }))
  const data = q.data

  if (!exam) return null
  if (!office && fm.loaded && !options.length) {
    return <Empty>Results are for the exam office and form masters. You are not form master (Period 1 teacher) of a class in this exam.</Empty>
  }
  if (office && !options.length) return <Empty>No classes have papers in this exam yet.</Empty>

  const title = cls ? classLabelText(cls.name, sectionId ? cls.sections.find((s) => s.id === sectionId)?.name : 'All sections') : ''
  const sizesOf = (r) => ({ class: data?.classSize, section: data?.sectionSizes?.[r.sectionId] })
  // the marks sheet of a student: the session's exams + overall result (server, step 32)
  const sheetOf = (r) => ({ card: data?.cards?.[r.enrollmentId], policy: data?.policy, declaredOn: data?.declaredOn })
  const printDmcs = (rows) => printer.print(resultTpl.design
    ? <CardPrint design={resultTpl.design} cards={rows.map((r) => ({ key: r.enrollmentId, data: resultCardData(resultTpl.common, exam, r, data.classInfo.name, sizesOf(r), sheetOf(r)) }))} />
    : <DmcPrint exam={exam} rows={rows} classInfo={data.classInfo} titleUrl={branding.titleUrl} watermarkUrl={branding.watermarkUrl} sizesOf={sizesOf} sheetOf={sheetOf} />,
    'portrait',
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={classId ? String(classId) : ''} onValueChange={(v) => set({ class: v, section: null })}>
          <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => <RichText text={classNameText(options.find((o) => String(o.classGroupId) === v)?.name ?? 'Class')} ordinal />}</SelectValue></SelectTrigger>
          <SelectContent>{options.map((o) => <SelectItem key={o.classGroupId} value={String(o.classGroupId)}><RichText text={classNameText(o.name)} ordinal /></SelectItem>)}</SelectContent>
        </Select>
        {cls && (office || cls.sections.length > 1) && (
          <Select value={sectionId ? String(sectionId) : 'all'} onValueChange={(v) => set({ section: v === 'all' ? null : v })}>
            <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === 'all' ? 'All sections' : cls.sections.find((s) => String(s.id) === v)?.name ?? 'Section')}</SelectValue></SelectTrigger>
            <SelectContent>
              {office && <SelectItem value="all">All sections</SelectItem>}
              {cls.sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {data && (
          <div className="ml-auto flex flex-wrap gap-1">
            <Button type="button" size="sm" variant="outline" disabled={!data.rows.length}
              onClick={() => printer.print(<ResultSheetPrint exam={exam} data={data} title={title} titleUrl={branding.titleUrl} />, 'landscape')}>
              <Printer className="mr-1 size-3.5" />Result sheet
            </Button>
            <Button type="button" size="sm" disabled={!data.rows.length} onClick={() => printDmcs(data.rows)}>
              <FileText className="mr-1 size-3.5" />Print DMCs ({data.rows.length})
            </Button>
          </div>
        )}
      </div>

      {(q.loading || (!office && !fm.loaded)) && <Skeleton className="h-64 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}

      {data && (
        <>
          {office && <OverallPolicy campusId={campusId} exam={exam} exams={exams} canEdit={can('update', 'Exam')} onSaved={() => { reloadExam(); q.reload() }} />}
          {data.sections.some((s) => s.listsSubmitted < s.listsTotal) && (
            <Alert>
              <AlertDescription>
                Award lists still open: {data.sections.filter((s) => s.listsSubmitted < s.listsTotal).map((s) => `${s.name} ${s.listsSubmitted}/${s.listsTotal}`).join(', ')}.
                Students missing marks show as “Pending”.
              </AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
            <Stat label="Students" value={data.summary.students} />
            <Stat label="Passed" value={data.summary.passed} tone="good" />
            <Stat label="Failed" value={data.summary.failed} tone={data.summary.failed ? 'bad' : null} />
            <Stat label="Pending" value={data.summary.pending} tone={data.summary.pending ? 'warn' : null} />
            <Stat label="Pass %" value={data.summary.passPercent ?? '—'} />
            <Stat label="Class average %" value={data.summary.average ?? '—'} />
          </div>
          {data.summary.top.length > 0 && (
            <p className="text-sm">
              <span className="text-muted-foreground">Top: </span>
              {data.summary.top.map((t) => <span key={t.enrollmentId} className="mr-3"><b>{ordinal(t.position)}</b> <RichText text={t.name} /> ({t.percent}%)</span>)}
            </p>
          )}
          <ResultTable key={key} data={data} campusId={campusId} exam={exam} classId={classId} sectionId={sectionId}
            onPrintOne={(r) => printDmcs([r])} onSaved={q.reload} />
        </>
      )}
    </div>
  )
}

function ResultTable({ data, campusId, exam, classId, sectionId, onPrintOne, onSaved }) {
  const [remarks, setRemarks] = useState(() => Object.fromEntries(data.rows.map((r) => [r.enrollmentId, r.remarks ?? ''])))
  const [saving, setSaving] = useState(false)
  const changed = data.rows.filter((r) => (remarks[r.enrollmentId] ?? '') !== (r.remarks ?? ''))
  const canEdit = data.canEditRemarks && Boolean(sectionId)
  const sort = useTableSort(data.rows, {
    roll: (r) => r.rollNo ?? r.classNo, name: (r) => r.student.fullName, sec: (r) => r.sectionName,
    ...Object.fromEntries(data.papers.map((p) => [`p${p.id}`, (r) => r.subjects.find((x) => x.paperId === p.id)?.marks])),
    total: (r) => r.obtained, pct: (r) => (r.result === 'pending' ? null : Number(r.percent)), grade: (r) => (r.grade ? Number(r.percent) : null),
    spos: (r) => r.sectionPosition, cpos: (r) => r.classPosition, result: (r) => RESULT[r.result]?.label,
  })

  const save = async () => {
    setSaving(true)
    const result = await saveRemarksService(campusId, exam.id, {
      classGroupId: classId, sectionId, entries: changed.map((r) => ({ enrollmentId: r.enrollmentId, remarks: remarks[r.enrollmentId] || null })),
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Remarks saved')
    onSaved()
  }

  if (!data.rows.length) return <Empty>No students in this class.</Empty>
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <SortHead sort={sort} k="roll" className="px-2 py-2 font-medium">Roll</SortHead>
              <SortHead sort={sort} k="name" className="px-2 py-2 font-medium">Student</SortHead>
              {!sectionId && <SortHead sort={sort} k="sec" className="px-2 py-2 font-medium">Sec.</SortHead>}
              {data.papers.map((p) => <SortHead key={p.id} sort={sort} k={`p${p.id}`} className="px-2 py-2 text-center font-medium">{p.subject}<br /><span className="font-normal">/{p.totalMarks}</span></SortHead>)}
              {[['total', 'Total'], ['pct', '%'], ['grade', 'Grade'], ['spos', 'Sec. pos.'], ['cpos', 'Class pos.'], ['result', 'Result']].map(([k, h]) => <SortHead key={k} sort={sort} k={k} className="px-2 py-2 text-center font-medium">{h}</SortHead>)}
              <th className="px-2 py-2 font-medium">Remarks (on the DMC)</th>
              <th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sort.rows.map((r) => (
              <tr key={r.enrollmentId} className={cn(r.result === 'fail' && 'bg-red-50/50 dark:bg-red-950/15')}>
                <td className="px-2 py-1.5 font-mono text-xs">{r.rollNo ?? r.classNo}</td>
                <td className="px-2 py-1.5">
                  <p className="whitespace-nowrap font-medium">{r.student.fullName}</p>
                  <p className="whitespace-nowrap text-xs text-muted-foreground">{r.student.fatherName}</p>
                </td>
                {!sectionId && <td className="px-2 py-1.5 text-xs">{r.sectionName}</td>}
                {r.subjects.map((s) => (
                  <td key={s.paperId} className={cn('px-2 py-1.5 text-center',
                    s.passed === false && 'font-semibold text-red-600 dark:text-red-400',
                    s.attendance === null && 'text-muted-foreground')}>
                    {cellText(s)}
                  </td>
                ))}
                <td className="whitespace-nowrap px-2 py-1.5 text-center">{marksText(r.obtained)}/{r.max}</td>
                <td className="px-2 py-1.5 text-center">{r.result === 'pending' ? '—' : r.percent}</td>
                <td className="px-2 py-1.5 text-center font-semibold">{r.grade ?? '—'}</td>
                <td className="px-2 py-1.5 text-center">{r.sectionPosition ? ordinal(r.sectionPosition) : '—'}</td>
                <td className="px-2 py-1.5 text-center">{r.classPosition ? ordinal(r.classPosition) : '—'}</td>
                <td className={cn('px-2 py-1.5 text-center font-semibold', RESULT[r.result].className)}>
                  {RESULT[r.result].label}{r.result === 'fail' && <span className="block text-[10px] font-normal">{r.failedSubjects} subject(s)</span>}
                </td>
                <td className="px-2 py-1.5">
                  {canEdit
                    ? <Input className="h-8 w-56" maxLength={500} value={remarks[r.enrollmentId] ?? ''} onChange={(e) => setRemarks((m) => ({ ...m, [r.enrollmentId]: e.target.value }))} placeholder="e.g. Good effort, keep it up" />
                    : <span className="text-xs">{r.remarks}</span>}
                </td>
                <td className="px-2 py-1.5">
                  <Button type="button" size="icon-sm" variant="ghost" title="Print this DMC" onClick={() => onPrintOne(r)}><FileText className="size-3.5" /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>Abs = absent (fails the paper) · Ex = exempt (not counted) · … = marks not entered · positions only for students who passed.</span>
        {data.canEditRemarks && !sectionId && <span>Pick one section to write remarks.</span>}
        {canEdit && (
          <Button type="button" size="sm" className="ml-auto" disabled={saving || !changed.length} onClick={save}>
            {saving ? 'Saving…' : `Save remarks${changed.length ? ` (${changed.length})` : ''}`}
          </Button>
        )}
      </div>
    </div>
  )
}
