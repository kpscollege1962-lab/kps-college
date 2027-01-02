import { useMemo, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { CalendarClock, ChevronDown, Copy, Plus, Printer, Trash2, UserRoundPen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button, buttonVariants } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { saveClassPapersService, copyPapersService, updateExamService } from '../services/exams.service'
import { updateSchoolExamService } from '../services/schoolExams.service'
import { duration, shortDate, timeRange } from '../utils/examFormat'
import { PaperModeToggle, OnPaperTag, OralTag } from '../components/PaperMode'
import { guessPaperMode } from '../utils/paperMode'
import { Empty } from '../components/Bits'
import { DateSheetPrint } from '../components/PrintSheets'
import PostponeDialog from '../components/PostponeDialog'
import { AddExamSubjectDialog, MarkerLinesDialog, MarkersDialog } from '../components/PaperMarkers'
import { defaultTeachers, effectiveMarker, markerKey, markerLine, openSections } from '../utils/paperMarkers'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { dateSheetData } from '@/modules/cards/utils/printoutData'


// Examination → Date sheet: the papers of each class (subject, date, time, marks). The office
// edits (one class at a time, copy to other classes); everyone else reads. Prints the whole
// date sheet (dates × classes) or one class on the campus letterhead.
export default function DateSheetPage() {
  const { campusId, exam, examLoading, canManage, can, reloadExam, reloadAll, printer, branding } = useOutletContext()
  // the date sheet in the design chosen in Cards & certificates → Printouts (a page per class);
  // none = the built-in sheet (several classes side by side)
  const sheetDesign = usePrintDesign(campusId, 'date_sheet')
  const printSheet = (list) => printer.print(sheetDesign.design
    ? <CardPrint design={sheetDesign.design} cards={list.map((c) => ({ key: c.id, data: dateSheetData(sheetDesign.common, exam, c) }))} />
    : <DateSheetPrint exam={exam} classes={list} titleUrl={branding.titleUrl} signs={sheetDesign.common} />,
  // a design prints on its own page shape; the built-in layout puts several classes side by side
  sheetDesign.design ? (sheetDesign.design.size.w > sheetDesign.design.size.h ? 'landscape' : 'portrait') : list.length > 1 ? 'landscape' : 'portrait')
  // the WHOLE date sheet: every class side by side (dates × classes) on one sheet, always the
  // overall layout (a design is one class per page)
  const printOverall = (list) => printer.print(<DateSheetPrint exam={exam} classes={list} titleUrl={branding.titleUrl} signs={sheetDesign.common} />, list.length > 1 ? 'landscape' : 'portrait')
  // every class on its own page: the chosen design, else the built-in one-class sheet
  const printEachClass = (list) => sheetDesign.design
    ? printSheet(list)
    : printer.print(<>{list.map((c) => <DateSheetPrint key={c.id} exam={exam} classes={[c]} titleUrl={branding.titleUrl} signs={sheetDesign.common} />)}</>, 'portrait')
  const [params, setParams] = useSearchParams()
  const classes = exam?.classes ?? []
  const withPapers = classes.filter((c) => c.papers.length)
  const wanted = Number(params.get('class')) || null
  const selected = classes.find((c) => c.id === wanted) ?? withPapers[0] ?? classes[0] ?? null
  const editable = canManage && exam?.status !== 'published'

  if (examLoading && !exam) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (!exam) return null
  if (!classes.length) return <Empty>No classes in this session. Add classes first.</Empty>

  const pick = (id) => {
    const next = new URLSearchParams(params)
    next.set('class', String(id))
    setParams(next, { replace: true })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {classes.map((c) => (
            <button key={c.id} type="button" onClick={() => pick(c.id)}
              className={cn('rounded-lg border px-2.5 py-1 text-sm',
                selected?.id === c.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted',
                !c.papers.length && selected?.id !== c.id && 'text-muted-foreground')}>
              <RichText text={classNameText(c.name)} ordinal />
              {c.papers.length > 0 && <span className="ml-1 text-xs opacity-70">({c.papers.length})</span>}
            </button>
          ))}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger className={cn(buttonVariants({ size: 'sm', variant: 'outline' }), 'ml-auto')} disabled={!withPapers.length}>
            <Printer className="mr-1 size-3.5" />Print date sheet<ChevronDown className="ml-1 size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => printOverall(withPapers)}>
              Whole date sheet (all classes on one sheet)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => printEachClass(withPapers)}>
              Each class on its own page{sheetDesign.design ? ' (Printouts design)' : ''}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <RulesBox key={`${exam.id}-${exam.datesheetRules ?? ''}`} campusId={campusId} exam={exam} canEdit={canManage} both={Boolean(exam.schoolExamId) && can('manage', 'SchoolExam')} onSaved={reloadExam} />

      {selected && (
        editable
          ? <ClassEditor key={`${selected.id}-${exam.id}-${selected.papers.map((p) => `${p.id}:${p.date}:${p.startTime}`).join(',')}-${JSON.stringify(selected.markers?.appointed ?? {})}`} campusId={campusId} exam={exam} cls={selected} classes={classes}
              onSaved={reloadExam} onCopied={reloadAll} printSheet={printSheet} />
          : <ClassView cls={selected} printSheet={printSheet} />
      )}
    </div>
  )
}

function ClassView({ cls, printSheet }) {
  if (!cls.papers.length) return <Empty>No papers for this class.</Empty>
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="font-semibold"><RichText text={classNameText(cls.name)} ordinal /> class</p>
        <Button type="button" size="xs" variant="ghost" onClick={() => printSheet([cls])}>
          <Printer className="mr-1 size-3.5" />Print this class
        </Button>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              {['Date', 'Subject', 'Time', 'Duration', 'Total', 'Pass %'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {cls.papers.map((p) => (
              <tr key={p.id}>
                <td className="whitespace-nowrap px-3 py-2">{shortDate(p.date)}{p.postponedFrom && <PostponedTag p={p} />}</td>
                <td className="px-3 py-2 font-medium">{p.subject}{p.mode === 'oral' && <OralTag className="ml-1.5" />}{p.answerOnPaper && <OnPaperTag className="ml-1.5" />}</td>
                <td className="whitespace-nowrap px-3 py-2">{timeRange(p.startTime, p.durationMinutes) || '—'}</td>
                <td className="px-3 py-2">{duration(p.durationMinutes) || '—'}</td>
                <td className="px-3 py-2">{p.totalMarks}{p.objMarks > 0 && <span className="block text-[11px] text-muted-foreground">{p.subjMarks > 0 ? `Obj/Oral ${p.objMarks} + Subj. ${p.subjMarks}` : 'Obj / Oral'}</span>}{weightLine(p) && <span className="block text-[11px] text-muted-foreground">{weightLine(p)}</span>}</td>
                <td className="px-3 py-2">{p.effectivePassPercent}%<span className="block text-[11px] text-muted-foreground">{p.effectivePassMarks} marks</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// "Postponed (was Mon 14 Dec)" under a paper's date; the reason on hover
function PostponedTag({ p }) {
  return (
    <span className="mt-0.5 block whitespace-nowrap text-[11px] font-medium text-amber-700 dark:text-amber-400" title={p.postponeReason || undefined}>
      Postponed (was {shortDate(p.postponedFrom)})
    </span>
  )
}

// "08:30" + 180 -> "11:30"; "08:30" -> "11:30" = 180
const addMinutes = (t, m) => {
  if (!t || !m) return ''
  const [h, mm] = t.split(':').map(Number)
  const x = h * 60 + mm + Number(m)
  return `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`
}
const minutesBetween = (a, b) => {
  if (!a || !b) return null
  const [h1, m1] = a.split(':').map(Number)
  const [h2, m2] = b.split(':').map(Number)
  const d = h2 * 60 + m2 - (h1 * 60 + m1)
  return d > 0 ? d : null
}
const toRow = (p) => ({
  key: `p${p.id}`,
  subjectId: String(p.subjectId),
  date: p.date ?? '',
  startTime: p.startTime ?? '',
  endTime: p.startTime && p.durationMinutes ? addMinutes(p.startTime, p.durationMinutes) : '',
  totalMarks: String(p.totalMarks),
  objMarks: p.objMarks ? String(p.objMarks) : '',
  attMarks: p.attendanceMarks ? String(p.attendanceMarks) : '',
  perfMarks: p.performanceMarks ? String(p.performanceMarks) : '',
  mode: p.mode ?? 'written',
  answerOnPaper: Boolean(p.answerOnPaper),
  passPercent: p.passPercent !== null && p.passPercent !== undefined ? String(p.passPercent) : '',
})
const strip = (r) => ({ subjectId: r.subjectId, date: r.date, startTime: r.startTime, endTime: r.endTime, totalMarks: r.totalMarks, objMarks: r.objMarks, attMarks: r.attMarks, perfMarks: r.perfMarks, mode: r.mode, passPercent: r.passPercent })
// weightage (marks for attendance / class performance inside the total): "Paper 80 · Attendance 10 · Class perf. 10"
const weightLine = (p) => (p.attendanceMarks > 0 || p.performanceMarks > 0
  ? [`Paper ${p.paperMarks}`, p.attendanceMarks > 0 && `Attendance ${p.attendanceMarks}`, p.performanceMarks > 0 && `Class perf. ${p.performanceMarks}`].filter(Boolean).join(' · ')
  : null)
const paperPart = (r) => (Number(r.totalMarks) || 0) - (Number(r.attMarks) || 0) - (Number(r.perfMarks) || 0)
// pass marks a pass % means: that % of the total, rounded up to whole marks (as on the server)
const passMarksFor = (total, pct) => (Number(total) > 0 && Number(pct) > 0 ? Math.ceil(Math.round(Number(total) * Number(pct)) / 100) : null)

// One class's date sheet. At the top, once for the class: which papers, start and end time, total
// and pass % ("Apply to all papers"). Each row can still be changed by hand for its own day.
function ClassEditor({ campusId, exam, cls, classes, onSaved, onCopied, printSheet }) {
  const [rows, setRows] = useState(() => cls.papers.map(toRow))
  const first = cls.papers[0]
  const [top, setTop] = useState(() => ({
    startTime: first?.startTime ?? '08:30',
    endTime: first?.startTime && first?.durationMinutes ? addMinutes(first.startTime, first.durationMinutes) : '11:30',
    totalMarks: first ? String(first.totalMarks) : '100',
    passPercent: first?.passPercent != null ? String(first.passPercent) : '',
    attMarks: first?.attendanceMarks ? String(first.attendanceMarks) : '',
    perfMarks: first?.performanceMarks ? String(first.performanceMarks) : '',
  }))
  const [saving, setSaving] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const [postponeOpen, setPostponeOpen] = useState(false)
  const postponedOf = new Map(cls.papers.filter((p) => p.postponedFrom).map((p) => [`p${p.id}`, p]))
  // extra subjects added by hand (not in this class's timetable)
  const [extra, setExtra] = useState([])
  // who enters the marks (per paper + section), changed here and saved with the date sheet
  const [choices, setChoices] = useState(() => new Map())
  const [addOpen, setAddOpen] = useState(false)
  const [markersFor, setMarkersFor] = useState(null) // { id, name, isNew }
  const staff = exam.staff ?? []
  const markers = cls.markers
  const subjects = useMemo(() => {
    const map = new Map(cls.timetableSubjects.map((x) => [x.id, x.name]))
    for (const p of cls.papers) map.set(p.subjectId, p.subject)
    for (const x of extra) map.set(x.id, x.name)
    return [...map].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [cls, extra])
  const addable = (exam.allSubjects ?? []).filter((x) => !subjects.some((s) => s.id === x.id))
  // a paper added by hand: on the date sheet at once, then "Who enters the marks?" when a
  // section has no timetable teacher for it
  const addExtra = (x) => {
    setAddOpen(false)
    if (!x) return
    if (!subjects.some((s) => s.id === x.id)) setExtra((e) => [...e, { id: x.id, name: x.name }])
    if (!rows.some((r) => r.subjectId === String(x.id))) setRows((rs) => [...rs, fromTop(x.id, x.name)])
    if (openSections(markers, choices, staff, x.id, cls.sections).length) setMarkersFor({ id: x.id, name: x.name, isNew: true })
  }
  const saveMarkers = (subjectId, list) => {
    setChoices((m) => {
      const next = new Map(m)
      for (const c of list) next.set(markerKey(subjectId, c.sectionId), { mode: c.mode, staffId: c.staffId })
      return next
    })
    setMarkersFor(null)
  }
  const used = new Set(rows.map((r) => r.subjectId))
  const dirty = choices.size > 0 || JSON.stringify(rows.map(strip)) !== JSON.stringify(cls.papers.map(toRow).map(strip))
  const setRow = (key, patch) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const nameOf = (id) => subjects.find((x) => String(x.id) === String(id))?.name ?? (exam.allSubjects ?? []).find((x) => String(x.id) === String(id))?.name
  const fromTop = (subjectId, name = nameOf(subjectId)) => ({
    key: `n${subjectId}`, subjectId: String(subjectId), date: '',
    startTime: top.startTime, endTime: top.endTime, totalMarks: top.totalMarks, objMarks: '', attMarks: top.attMarks, perfMarks: top.perfMarks, mode: guessPaperMode(name), passPercent: top.passPercent,
  })
  const toggleSubject = (id) => setRows((rs) => (rs.some((r) => r.subjectId === String(id))
    ? rs.filter((r) => r.subjectId !== String(id))
    : [...rs, fromTop(id)]))
  const applyTop = () => setRows((rs) => rs.map((r) => ({ ...r, startTime: top.startTime, endTime: top.endTime, totalMarks: top.totalMarks, passPercent: top.passPercent, attMarks: top.attMarks, perfMarks: top.perfMarks })))
  const topMinutes = minutesBetween(top.startTime, top.endTime)

  const problems = rows.map((r) => {
    if (!r.subjectId) return 'Choose the subject'
    if (openSections(markers, choices, staff, r.subjectId, cls.sections).length) return 'Who enters the marks? Choose'
    if (!(Number(r.totalMarks) > 0)) return 'Total marks?'
    if (r.passPercent !== '' && !(Number(r.passPercent) > 0 && Number(r.passPercent) <= 100)) return 'Pass % must be 1 to 100'
    if (Number(r.attMarks) < 0 || Number(r.perfMarks) < 0) return 'Attendance / class performance below 0'
    if (paperPart(r) <= 0) return 'Attendance + class performance must be less than the total'
    if (r.objMarks !== '' && (Number(r.objMarks) < 0 || Number(r.objMarks) > paperPart(r))) return 'Objective / Oral more than the paper part'
    if (r.startTime && r.endTime && !minutesBetween(r.startTime, r.endTime)) return 'Ends before it starts'
    if (r.date && exam.startDate && r.date < exam.startDate) return 'Before the exam starts'
    if (r.date && exam.endDate && r.date > exam.endDate) return 'After the exam ends'
    return null
  })
  const clashes = new Set()
  rows.forEach((r, i) => rows.forEach((o, j) => {
    if (i < j && r.date && r.date === o.date && r.startTime && r.startTime === o.startTime) { clashes.add(r.key); clashes.add(o.key) }
  }))
  const custom = (r) => r.startTime !== top.startTime || r.endTime !== top.endTime

  const save = async () => {
    setSaving(true)
    const onSheet = new Set(rows.map((r) => r.subjectId))
    const markerList = [...choices].map(([k, c]) => {
      const [subjectId, sectionId] = k.split('-').map(Number)
      return { subjectId, sectionId, mode: c.mode, staffId: c.staffId ?? null }
    }).filter((m) => onSheet.has(String(m.subjectId)))
    const result = await saveClassPapersService(campusId, exam.id, cls.id, rows.map((r) => ({
      subjectId: Number(r.subjectId),
      date: r.date || null,
      startTime: r.startTime || null,
      durationMinutes: minutesBetween(r.startTime, r.endTime),
      totalMarks: Number(r.totalMarks),
      objMarks: r.objMarks === '' ? null : Number(r.objMarks),
      attendanceMarks: r.attMarks === '' ? null : Number(r.attMarks),
      performanceMarks: r.perfMarks === '' ? null : Number(r.perfMarks),
      mode: r.mode,
      passPercent: r.passPercent === '' ? null : Number(r.passPercent),
    })), markerList)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Date sheet saved')
    setChoices(new Map())
    onSaved()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold"><RichText text={classNameText(cls.name)} ordinal /> class</p>
        <span className="text-xs text-muted-foreground">Sections: {cls.sections.map((x) => x.name).join(', ') || '—'}</span>
        <div className="ml-auto flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="outline" disabled={!cls.papers.length || dirty} onClick={() => setCopyOpen(true)}
            title={dirty ? 'Save first' : 'Copy these papers to other classes'}>
            <Copy className="mr-1 size-3.5" />Copy to classes
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={!cls.papers.some((p) => p.date) || dirty} onClick={() => setPostponeOpen(true)}
            title={dirty ? 'Save first' : 'Move a paper to a later date and tell the students'}>
            <CalendarClock className="mr-1 size-3.5" />Postpone a paper
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={!cls.papers.length}
            onClick={() => printSheet([cls])}>
            <Printer className="mr-1 size-3.5" />Print
          </Button>
        </div>
      </div>
      {postponeOpen && (
        <PostponeDialog open onOpenChange={setPostponeOpen} campusId={campusId} exam={exam} cls={cls}
          onDone={() => { setPostponeOpen(false); onSaved() }} />
      )}

      {/* Once for the class: the papers and their usual timing / marks */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-3">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground">Papers</p>
          {subjects.length === 0 ? <p className="text-sm text-muted-foreground">This class has no subjects in the timetable: add one below.</p> : (
            <div className="flex flex-wrap gap-1.5">
              {subjects.map((x) => {
                const on = used.has(String(x.id))
                return (
                  <button key={x.id} type="button" onClick={() => toggleSubject(x.id)}
                    className={cn('rounded-full border px-2.5 py-0.5 text-sm', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:bg-muted')}>
                    {x.name}
                  </button>
                )
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => setAddOpen(true)}>
              <Plus className="mr-1 size-3.5" />Add exam subject
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1"><p className="text-[11px] text-muted-foreground">Starts</p><Input type="time" className="h-8 w-28" value={top.startTime} onChange={(e) => setTop((t) => ({ ...t, startTime: e.target.value }))} /></div>
          <div className="space-y-1"><p className="text-[11px] text-muted-foreground">Ends</p><Input type="time" className="h-8 w-28" value={top.endTime} onChange={(e) => setTop((t) => ({ ...t, endTime: e.target.value }))} /></div>
          <div className="space-y-1"><p className="text-[11px] text-muted-foreground">Total marks</p><Input type="number" min="1" className="h-8 w-24" value={top.totalMarks} onChange={(e) => setTop((t) => ({ ...t, totalMarks: e.target.value }))} /></div>
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">Pass %</p>
            <Input type="number" min="1" max="100" step="any" className="h-8 w-24" value={top.passPercent} placeholder={String(exam.passPercent)}
              onChange={(e) => setTop((t) => ({ ...t, passPercent: e.target.value }))} />
          </div>
          <div className="space-y-1" title="Marks of the paper's total given for attendance (worked out from the daily register)">
            <p className="text-[11px] text-muted-foreground">Attendance marks</p>
            <Input type="number" min="0" step="any" className="h-8 w-24" value={top.attMarks} placeholder="0"
              onChange={(e) => setTop((t) => ({ ...t, attMarks: e.target.value }))} />
          </div>
          <div className="space-y-1" title="Marks of the paper's total given for class performance (entered by the teacher)">
            <p className="text-[11px] text-muted-foreground">Class performance</p>
            <Input type="number" min="0" step="any" className="h-8 w-24" value={top.perfMarks} placeholder="0"
              onChange={(e) => setTop((t) => ({ ...t, perfMarks: e.target.value }))} />
          </div>
          <Button type="button" size="sm" variant="outline" disabled={!rows.length || !topMinutes} onClick={applyTop}>Apply to all papers</Button>
          {topMinutes ? <span className="text-xs text-muted-foreground">{duration(topMinutes)}</span> : <span className="text-xs text-destructive">Ends before it starts</span>}
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty>Tick the papers above.</Empty>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                {['Paper', 'Written / Oral', 'Date', 'Starts', 'Ends', 'Total', 'Attendance', 'Class perf.', 'Obj / Oral', 'Pass %', ''].map((h, i) => <th key={i} className="px-2 py-2 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r, i) => (
                <tr key={r.key} className="align-top">
                  <td className="px-2 py-1.5">
                    <p className="pt-1.5 font-medium">{subjects.find((x) => String(x.id) === r.subjectId)?.name ?? '—'}</p>
                    <MarkerCell line={markerLine(markers, choices, staff, r.subjectId, cls.sections)} missing={problems[i] === 'Who enters the marks? Choose'}
                      changed={cls.sections.some((sec) => choices.has(markerKey(r.subjectId, sec.id)))}
                      onClick={() => setMarkersFor({ id: Number(r.subjectId), name: nameOf(r.subjectId) ?? 'this paper', isNew: false })} />
                    {problems[i] && problems[i] !== 'Who enters the marks? Choose' && <p className="mt-0.5 text-[11px] text-destructive">{problems[i]}</p>}
                    {clashes.has(r.key) && <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">Same date and time as another paper</p>}
                  </td>
                  <td className="px-2 py-1.5 pt-2">
                    <PaperModeToggle value={r.mode} onChange={(v) => setRow(r.key, { mode: v })} />
                    {r.mode !== 'oral' && r.answerOnPaper && <p className="mt-1"><OnPaperTag /></p>}
                    {r.mode === 'oral' && <p className="mt-0.5 max-w-[7.5rem] text-[10px] leading-tight text-muted-foreground">No answer sheet, no seat that day</p>}
                  </td>
                  <td className="px-2 py-1.5">
                    <DatePicker value={r.date} onChange={(v) => setRow(r.key, { date: v ?? '' })} className="w-36" />
                    {postponedOf.has(r.key) && <PostponedTag p={postponedOf.get(r.key)} />}
                  </td>
                  <td className="px-2 py-1.5"><Input type="time" className={cn('h-8 w-28', custom(r) && 'border-amber-400')} value={r.startTime} onChange={(e) => setRow(r.key, { startTime: e.target.value })} /></td>
                  <td className="px-2 py-1.5">
                    <Input type="time" className={cn('h-8 w-28', custom(r) && 'border-amber-400')} value={r.endTime} onChange={(e) => setRow(r.key, { endTime: e.target.value })} />
                    {custom(r) && <p className="mt-0.5 text-[10px] text-amber-700 dark:text-amber-400">own time</p>}
                  </td>
                  <td className="px-2 py-1.5">
                    <Input type="number" min="1" max="1000" step="any" className="h-8 w-20" value={r.totalMarks} onChange={(e) => setRow(r.key, { totalMarks: e.target.value })} />
                    {(Number(r.attMarks) > 0 || Number(r.perfMarks) > 0) && <p className="mt-0.5 text-[10px] text-muted-foreground">Paper {Math.max(0, paperPart(r))}</p>}
                  </td>
                  <td className="px-2 py-1.5">
                    <Input type="number" min="0" step="any" className="h-8 w-16" value={r.attMarks} placeholder="0"
                      title="Marks for attendance, worked out from the daily register" onChange={(e) => setRow(r.key, { attMarks: e.target.value })} />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input type="number" min="0" step="any" className="h-8 w-16" value={r.perfMarks} placeholder="0"
                      title="Marks for class performance, entered by the teacher" onChange={(e) => setRow(r.key, { perfMarks: e.target.value })} />
                  </td>
                  <td className="px-2 py-1.5">
                    <Input type="number" min="0" max="1000" step="any" className="h-8 w-20" value={r.objMarks} placeholder="0"
                      title="Objective / Oral part of the total. The rest is Subjective." onChange={(e) => setRow(r.key, { objMarks: e.target.value })} />
                    <p className="mt-0.5 text-[10px] text-muted-foreground">Subj. {Math.max(0, paperPart(r) - (Number(r.objMarks) || 0))}</p>
                  </td>
                  <td className="px-2 py-1.5">
                    <Input type="number" min="1" max="100" step="any" className="h-8 w-20" value={r.passPercent} placeholder={String(exam.passPercent)}
                      onChange={(e) => setRow(r.key, { passPercent: e.target.value })} />
                    {passMarksFor(r.totalMarks, r.passPercent === '' ? exam.passPercent : r.passPercent) != null && (
                      <p className="mt-0.5 text-[10px] text-muted-foreground">{passMarksFor(r.totalMarks, r.passPercent === '' ? exam.passPercent : r.passPercent)} marks</p>
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <Button type="button" size="icon-sm" variant="ghost" title="Remove" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" className="ml-auto" disabled={saving || !dirty || problems.some(Boolean)} onClick={save}>
          {saving ? 'Saving…' : 'Save date sheet'}
        </Button>
      </div>

      <AddExamSubjectDialog open={addOpen} onClose={() => setAddOpen(false)} campusId={campusId} addable={addable} onAdded={addExtra}
        parents={cls.timetableSubjects.filter((x) => (exam.allSubjects ?? []).some((s) => s.id === x.id && s.usedFor === 'both'))} />
      {markersFor && (
        <MarkersDialog key={markersFor.id} open onClose={() => setMarkersFor(null)} cls={cls} subject={markersFor} markers={markers}
          choices={choices} staff={staff} isNew={markersFor.isNew} onSave={(list) => saveMarkers(markersFor.id, list)} />
      )}
      <CopyDialog open={copyOpen} onClose={() => setCopyOpen(false)} campusId={campusId} exam={exam} from={cls} classes={classes} onCopied={onCopied} />
    </div>
  )
}

// Under the paper's name: who enters its marks (click = change), red when a section has nobody
function MarkerCell({ line, missing, changed, onClick }) {
  return (
    <button type="button" onClick={onClick} title="Who enters the marks of this paper"
      className={cn('mt-0.5 flex max-w-[15rem] items-start gap-1 text-left text-[11px] leading-snug hover:underline',
        missing ? 'font-medium text-destructive' : 'text-muted-foreground')}>
      <UserRoundPen className="mt-px size-3 shrink-0" />
      <span>{missing ? 'Who enters the marks? Choose' : <>Marks: {line}{changed && <span className="text-amber-700 dark:text-amber-400"> (goes on Save)</span>}</>}</span>
    </button>
  )
}

function CopyDialog({ open, onClose, campusId, exam, from, classes, onCopied }) {
  const targets = classes.filter((c) => c.id !== from.id && !c.papers.length)
  const [picked, setPicked] = useState([])
  const [saving, setSaving] = useState(false)
  // who enters the marks in the classes copied to (only the sections with nobody for a paper)
  const [choices, setChoices] = useState(() => new Map())
  const [askFor, setAskFor] = useState(null) // a paper { id, name }
  const staff = exam.staff ?? []
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const papers = [...new Map(from.papers.map((p) => [p.subjectId, { id: p.subjectId, name: p.subject }])).values()]
  const chosen = targets.filter((c) => picked.includes(c.id))
  // per paper: the sections of the ticked classes that still have nobody
  const gapsOf = (paper) => chosen.flatMap((c) => openSections(c.markers, choices, staff, paper.id, c.sections).map((sec) => ({ cls: c, sec })))
  const needs = papers.map((p) => ({ paper: p, gaps: gapsOf(p) }))
  const anyGap = needs.some((n) => n.gaps.length)
  // lines of the dialog: every section of the ticked classes that had nobody, or was chosen here
  const linesFor = (paper) => chosen.flatMap((c) => c.sections
    .filter((sec) => choices.has(markerKey(paper.id, sec.id)) || !effectiveMarker(c.markers, new Map(), staff, paper.id, sec.id))
    .map((sec) => ({
      sectionId: sec.id, label: `${classNameText(c.name)} · ${sec.name}`, own: defaultTeachers(c.markers, paper.id, sec.id), staff,
      current: effectiveMarker(c.markers, choices, staff, paper.id, sec.id),
    })))
  const close = () => { setPicked([]); setChoices(new Map()); onClose() }
  const run = async () => {
    setSaving(true)
    const sectionsOn = new Set(chosen.flatMap((c) => c.sections.map((x) => x.id)))
    const markers = [...choices].map(([k, c]) => {
      const [subjectId, sectionId] = k.split('-').map(Number)
      return { subjectId, sectionId, mode: c.mode, staffId: c.staffId ?? null }
    }).filter((m) => sectionsOn.has(m.sectionId))
    const result = await copyPapersService(campusId, exam.id, { fromClassGroupId: from.id, toClassGroupIds: picked, markers })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`Copied to ${result.data.copied} class(es). Check the subjects of each class.`)
    close()
    onCopied()
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && close()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Copy papers to other classes</DialogTitle>
          <DialogDescription>The same subjects, dates, times and marks. Only classes with no papers yet are listed.</DialogDescription>
        </DialogHeader>
        {targets.length === 0 ? <p className="text-sm text-muted-foreground">Every other class already has papers.</p> : (
          <div className="grid grid-cols-2 gap-2">
            {targets.map((c) => (
              <label key={c.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={picked.includes(c.id)} onCheckedChange={() => toggle(c.id)} />
                <RichText text={classNameText(c.name)} ordinal />
              </label>
            ))}
          </div>
        )}
        {chosen.length > 0 && (
          <div className="space-y-1.5 rounded-lg border border-border p-2">
            <p className="text-xs font-semibold text-muted-foreground">Who enters the marks</p>
            {needs.map(({ paper, gaps }) => {
              const set = chosen.some((c) => c.sections.some((sec) => choices.has(markerKey(paper.id, sec.id))))
              if (!gaps.length && !set) return null
              return (
                <div key={paper.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{paper.name}</span>{' '}
                    {gaps.length
                      ? <span className="text-[11px] text-destructive">nobody in {gaps.map((g) => `${classNameText(g.cls.name)} ${g.sec.name}`).join(', ')}</span>
                      : <span className="text-[11px] text-muted-foreground">chosen</span>}
                  </span>
                  <Button type="button" size="xs" variant={gaps.length ? 'default' : 'outline'} onClick={() => setAskFor(paper)}>
                    <UserRoundPen className="mr-1 size-3" />{gaps.length ? 'Choose' : 'Change'}
                  </Button>
                </div>
              )
            })}
            {!needs.some((n) => n.gaps.length || chosen.some((c) => c.sections.some((sec) => choices.has(markerKey(n.paper.id, sec.id))))) && (
              <p className="text-[11px] text-muted-foreground">Every paper has its timetable teacher in these classes.</p>
            )}
          </div>
        )}
        {askFor && (
          <MarkerLinesDialog key={askFor.id} open onClose={() => setAskFor(null)} lines={linesFor(askFor)}
            title={`Who enters the marks of ${askFor.name}?`}
            description="These sections have no timetable teacher for this paper. Choose a teacher or the exam office for each."
            onSave={(list) => {
              setChoices((m) => {
                const next = new Map(m)
                for (const c of list) next.set(markerKey(askFor.id, c.sectionId), { mode: c.mode, staffId: c.staffId })
                return next
              })
              setAskFor(null)
            }} />
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={saving}>Cancel</Button>
          <Button type="button" disabled={saving || !picked.length || anyGap} onClick={run}
            title={anyGap ? 'Choose who enters the marks first' : undefined}>
            {saving ? 'Copying…' : `Copy to ${picked.length || ''} class(es)`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Rules and regulations of the date sheet, written by the exam office; printed with it.
// `both`: the exam is linked to the other campus (school exam) → saved for both campuses.
function RulesBox({ campusId, exam, canEdit, both = false, onSaved }) {
  const [text, setText] = useState(exam.datesheetRules ?? '')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  if (!canEdit && !exam.datesheetRules) return null
  const save = async () => {
    setSaving(true)
    const body = { datesheetRules: text.trim() || null }
    const result = both ? await updateSchoolExamService(exam.schoolExamId, body) : await updateExamService(campusId, exam.id, body)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast[result.data?.problems?.length ? 'warning' : 'success'](both ? result.message : 'Rules saved')
    setOpen(false)
    onSaved()
  }
  return (
    <div className="rounded-2xl border border-border bg-card px-4 py-3">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold">Rules &amp; regulations</p>
        <span className="text-xs text-muted-foreground">printed with the date sheet</span>
        {canEdit && !open && <Button type="button" size="xs" variant="outline" className="ml-auto" onClick={() => setOpen(true)}>{exam.datesheetRules ? 'Edit' : 'Add rules'}</Button>}
      </div>
      {open ? (
        <div className="mt-2 space-y-2">
          <Textarea rows={6} dir="auto" value={text} maxLength={5000} onChange={(e) => setText(e.target.value)}
            placeholder={'One rule per line, e.g.\nReach the school 15 minutes before the paper.\nMobile phones are not allowed.\nNo student may leave before half the time.'} />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={() => { setText(exam.datesheetRules ?? ''); setOpen(false) }}>Cancel</Button>
            <Button type="button" size="sm" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save rules'}</Button>
          </div>
        </div>
      ) : exam.datesheetRules ? (
        <ol className="mt-1 list-decimal pl-5 text-sm">{exam.datesheetRules.split('\n').filter((l) => l.trim()).map((l, i) => <li key={i} dir="auto">{l}</li>)}</ol>
      ) : <p className="mt-1 text-xs text-muted-foreground">No rules yet.</p>}
    </div>
  )
}
