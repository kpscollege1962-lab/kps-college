import { useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { ArrowLeft, Plus, Printer, Trash2, UserRoundPen, Wand2, X } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import * as svc from '../services/schoolExams.service'
import { getExamService } from '../services/exams.service'
import { AdmitCardsPrint } from '../components/PrintSheets'
import { ROLL_MODES } from '../utils/rollModes'
import CardPrint from '@/modules/cards/components/CardPrint'
import { printDesignService } from '@/modules/cards/services/cards.service'
import { resolvePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { admitCardData } from '@/modules/cards/utils/printoutData'
import { getSheetBrandingService } from '@/modules/homework/services/sheetBranding.service'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import { PaperModeToggle } from '../components/PaperMode'
import { guessPaperMode } from '../utils/paperMode'
import { AddExamSubjectDialog, MarkerLinesDialog } from '../components/PaperMarkers'
import { defaultTeachers, effectiveMarker, markerKey, markerLine, openSections } from '../utils/paperMarkers'
import ReportTitle from '@/components/print/ReportTitle'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'

const STATUSES = [
  { value: 'draft', label: 'Draft' }, { value: 'scheduled', label: 'Scheduled' },
  { value: 'marking', label: 'Marking' }, { value: 'published', label: 'Published' },
]
const TABS = [
  { value: 'date-sheet', label: 'Date sheet by class' },
  { value: 'roll-numbers', label: 'Roll numbers' }, { value: 'results', label: 'Results' }, { value: 'gazette', label: 'Gazette' },
]
const statusLabel = (s) => (s === 'mixed' ? 'Different per campus' : STATUSES.find((x) => x.value === s)?.label ?? s)
const levelText = (l) => l.classes.map((c) => `${classNameText(c.name)} (${c.campusName})`).join(' · ')

// Examination → an exam made for BOTH campuses (badge "Both campuses" on the exam): the work done
// for the whole school at once (Super Admin, School Admin): the date sheet per class level, roll
// numbers across the campuses, combined results and gazette. The exam itself (name, dates, grades,
// status, separating the campuses) is managed from the Examination page (New exam / Edit). Each
// campus still works on its own exam (marks, award lists; the Campus Admin sees only their campus).
// URL: id (school exam), tab, level. No id → the Examination page.
export default function SchoolExamsPage() {
  const { activeSession } = useSessionContext()
  const sessionId = activeSession?.id
  const [params, setParams] = useSearchParams()
  const id = Number(params.get('id')) || null
  const update = (patch) => setParams((p) => {
    const next = new URLSearchParams(p)
    for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined || v === '') next.delete(k); else next.set(k, String(v)) }
    return next
  })
  if (!id) return <Navigate to="/portal/exams" replace />
  if (!sessionId) return <p className="text-sm text-muted-foreground">Choose an academic session.</p>
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'date-sheet'
  return <SchoolExam id={id} tab={tab} level={params.get('level')} update={update} />
}

function SchoolExam({ id, tab, level, update }) {
  const { activeRole } = useRoleContext()
  const campusScope = useCampusScope() // back to the campus last worked on
  const [stamp, setStamp] = useState(0)
  const q = useFeeQuery(`school-exam-levels|${id}|${stamp}`, () => svc.schoolLevelsService(id))
  const reload = () => setStamp((n) => n + 1)
  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  const data = q.data
  const se = data.schoolExam
  const back = se.exams.find((e) => String(e.campusId) === String(campusScope.campusId ?? activeRole?.campusId)) ?? se.exams[0]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <Link to={back ? `/portal/exams/date-sheet?campus=${back.campusId}&exam=${back.examId}` : '/portal/exams'} className="mt-1.5 text-muted-foreground hover:text-foreground" title="Back to the exam">
          <ArrowLeft className="size-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{se.name}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Both campuses · {statusLabel(se.status)} · date sheet, roll numbers, results and gazette for the whole school</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {se.exams.map((e) => (
            <Link key={e.examId} to={`/portal/exams/list?campus=${e.campusId}&exam=${e.examId}`} className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted" title="This campus's own exam (marks, award lists...)">
              {e.campusName}: {statusLabel(e.status)}
            </Link>
          ))}
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border">
        {TABS.map((t) => (
          <button key={t.value} type="button" onClick={() => update({ tab: t.value })}
            className={cn('-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm', tab === t.value ? 'border-primary font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
            {t.label}
          </button>
        ))}
      </nav>
      {tab === 'date-sheet' && <DateSheetTab id={id} data={data} level={level} update={update} onSaved={reload} />}
      {tab === 'roll-numbers' && <RollNumbersTab id={id} levels={data.levels} />}
      {tab === 'results' && <ResultsTab id={id} se={se} levels={data.levels} level={level} update={update} />}
      {tab === 'gazette' && <GazetteTab id={id} se={se} />}
    </div>
  )
}

const blankPaper = () => ({ subjectId: '', date: '', startTime: '', durationMinutes: '', totalMarks: '', objMarks: '', attMarks: '', perfMarks: '', mode: 'written', passPercent: '' })

function DateSheetTab({ id, data, level, update, onSaved }) {
  const ability = useAbility(AbilityContext)
  const canManage = ability.can('manage', 'SchoolExam')
  const levels = data.levels
  const current = levels.find((l) => String(l.level) === String(level)) ?? null
  const [rows, setRows] = useState(null)
  const [rowsFor, setRowsFor] = useState(null)
  // who enters the marks per paper + section (sections of every campus), saved with the papers
  const [choices, setChoices] = useState(() => new Map())
  const [askFor, setAskFor] = useState(null) // { id, name }
  const [addOpen, setAddOpen] = useState(false)
  const [extraSubjects, setExtraSubjects] = useState([])
  const subjects = [...data.allSubjects, ...extraSubjects.filter((x) => !data.allSubjects.some((s) => s.id === x.id))]
  const staffOf = (c) => data.staffByCampus?.[c.campusId] ?? []
  const gapsOf = (subjectId) => (current?.classes ?? []).flatMap((c) => openSections(c.markers, choices, staffOf(c), subjectId, c.sections).map((sec) => ({ c, sec })))
  const lineOf = (subjectId) => (current?.classes ?? []).map((c) => `${c.campusName ?? ''} ${classNameText(c.name)}: ${markerLine(c.markers, choices, staffOf(c), subjectId, c.sections) ?? '—'}`).join(' · ')
  const linesFor = (subjectId) => (current?.classes ?? []).flatMap((c) => c.sections.map((sec) => ({
    sectionId: sec.id, label: `${c.campusName ?? ''} ${classNameText(c.name)} · ${sec.name}`, own: defaultTeachers(c.markers, subjectId, sec.id), staff: staffOf(c),
    current: effectiveMarker(c.markers, choices, staffOf(c), subjectId, sec.id),
  })))
  const nameOfSubject = (id) => subjects.find((s) => String(s.id) === String(id))?.name
  const askIfOpen = (id) => { if (gapsOf(Number(id)).length) setAskFor({ id: Number(id), name: nameOfSubject(id) ?? 'this paper' }) }
  if (current && rowsFor !== current) {
    setRowsFor(current)
    setChoices(new Map())
    const src = current.classes.find((c) => c.papers.length)?.papers ?? []
    setRows(src.length ? src.map((p) => ({
      subjectId: String(p.subjectId), subjectName: p.subject ?? '', date: p.date ?? '', startTime: p.startTime ?? '', durationMinutes: p.durationMinutes ? String(p.durationMinutes) : '',
      totalMarks: p.totalMarks ? String(p.totalMarks) : '', objMarks: p.objMarks ? String(p.objMarks) : '',
      attMarks: p.attendanceMarks ? String(p.attendanceMarks) : '', perfMarks: p.performanceMarks ? String(p.performanceMarks) : '', mode: p.mode ?? 'written', passPercent: p.passPercent != null ? String(p.passPercent) : '',
    })) : [blankPaper()])
  }
  const [busy, setBusy] = useState(false)
  const setRow = (i, patch) => setRows((r) => r.map((x, n) => (n === i ? { ...x, ...patch } : x)))
  const save = async () => {
    const papers = rows.filter((r) => r.subjectId).map((r) => ({
      subjectId: Number(r.subjectId), totalMarks: Number(r.totalMarks),
      ...(r.date ? { date: r.date } : {}), ...(r.startTime ? { startTime: r.startTime } : {}),
      ...(r.durationMinutes ? { durationMinutes: Number(r.durationMinutes) } : {}), ...(r.passPercent !== '' ? { passPercent: Number(r.passPercent) } : {}),
      objMarks: r.objMarks !== '' ? Number(r.objMarks) : null,
      attendanceMarks: r.attMarks !== '' ? Number(r.attMarks) : null,
      performanceMarks: r.perfMarks !== '' ? Number(r.perfMarks) : null,
      mode: r.mode ?? 'written',
    }))
    if (papers.some((p) => !(p.totalMarks > 0))) { toast.error('Every paper needs its total marks'); return }
    const partOf = (p) => p.totalMarks - (p.attendanceMarks ?? 0) - (p.performanceMarks ?? 0)
    if (papers.some((p) => (p.attendanceMarks ?? 0) < 0 || (p.performanceMarks ?? 0) < 0 || partOf(p) <= 0)) { toast.error('Attendance + class performance marks must be less than the total'); return }
    if (papers.some((p) => p.objMarks !== null && (p.objMarks < 0 || p.objMarks > partOf(p)))) { toast.error('Objective / Oral marks cannot be more than the paper part'); return }
    if (papers.some((p) => p.passPercent !== undefined && !(p.passPercent > 0 && p.passPercent <= 100))) { toast.error('Pass % must be 1 to 100'); return }
    const open = papers.find((p) => gapsOf(p.subjectId).length)
    if (open) { toast.error(`Choose who enters the marks of ${nameOfSubject(open.subjectId) ?? 'a paper'}`); askIfOpen(open.subjectId); return }
    const onSheet = new Set(papers.map((p) => p.subjectId))
    const markers = [...choices].map(([k, c]) => {
      const [subjectId, sectionId] = k.split('-').map(Number)
      return { subjectId, sectionId, mode: c.mode, staffId: c.staffId ?? null }
    }).filter((m) => onSheet.has(m.subjectId))
    setBusy(true)
    const r = await svc.saveLevelPapersService(id, current.level, { papers, markers })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    setChoices(new Map())
    toast[r.data.problems?.length ? 'warning' : 'success'](r.message)
    setRowsFor(null)
    onSaved()
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
      <div className="space-y-1 rounded-2xl border border-border bg-card p-2">
        {levels.map((l) => (
          <button key={l.level} type="button" onClick={() => update({ level: l.level })}
            className={cn('w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted', String(l.level) === String(level) && 'bg-accent font-medium')}>
            {l.classes.map((c, i) => <span key={`${c.campusId}-${c.classGroupId}`}>{i > 0 && ' · '}<RichText text={classNameText(c.name)} ordinal /> <span className="text-[11px] text-muted-foreground">{c.campusName}</span></span>)}
            <span className="block text-[11px] text-muted-foreground">{l.classes.map((c) => `${c.papers.length} paper(s)`).join(' · ')}</span>
          </button>
        ))}
      </div>
      {!current ? <p className="text-sm text-muted-foreground">Choose a class on the left. Its date sheet is saved for that class on both campuses.</p> : rows && (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
          <p className="text-sm">Date sheet for <b>{levelText(current)}</b>. Saving replaces each of these classes&apos; papers (a paper with marks cannot be removed).</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground">
                <th className="px-1 py-1 font-medium">Subject</th><th className="px-1 py-1 font-medium">Written / Oral</th><th className="px-1 py-1 font-medium">Date</th><th className="px-1 py-1 font-medium">Starts</th>
                <th className="px-1 py-1 font-medium">Minutes</th><th className="px-1 py-1 font-medium">Total</th>
                <th className="px-1 py-1 font-medium" title="Marks of the total for attendance (from the daily register)">Attendance</th>
                <th className="px-1 py-1 font-medium" title="Marks of the total for class performance (entered by the teacher)">Class perf.</th>
                <th className="px-1 py-1 font-medium" title="Objective / Oral part of the total; the rest is Subjective">Obj / Oral</th><th className="px-1 py-1 font-medium">Pass %</th><th />
              </tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="px-1 py-1">
                      <Select value={r.subjectId} disabled={!canManage} onValueChange={(v) => { setRow(i, { subjectId: v, mode: guessPaperMode(nameOfSubject(v)) }); askIfOpen(v) }}>
                        <SelectTrigger className="h-8 w-48"><SelectValue>{(v) => nameOfSubject(v) ?? (r.subjectName || 'Subject')}</SelectValue></SelectTrigger>
                        <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}{s.splitFrom ? ` (from ${s.splitFrom})` : s.examOnly ? ' (exam paper)' : ''}</SelectItem>)}</SelectContent>
                      </Select>
                      {r.subjectId && !subjects.some((s) => String(s.id) === r.subjectId) && (
                        <span className="block text-[11px] text-amber-700 dark:text-amber-400">Not an exam subject: remove it</span>
                      )}
                      {r.subjectId && subjects.some((s) => String(s.id) === r.subjectId) && (() => {
                        const gaps = gapsOf(Number(r.subjectId))
                        return (
                          <button type="button" disabled={!canManage} onClick={() => setAskFor({ id: Number(r.subjectId), name: nameOfSubject(r.subjectId) })}
                            title="Who enters the marks of this paper"
                            className={cn('mt-0.5 flex max-w-[18rem] items-start gap-1 text-left text-[11px] leading-snug enabled:hover:underline', gaps.length ? 'font-medium text-destructive' : 'text-muted-foreground')}>
                            <UserRoundPen className="mt-px size-3 shrink-0" />
                            <span>{gaps.length ? `Who enters the marks? Choose (${gaps.map((g) => `${g.c.campusName ?? ''} ${classNameText(g.c.name)} ${g.sec.name}`).join(', ')})` : `Marks: ${lineOf(Number(r.subjectId))}`}</span>
                          </button>
                        )
                      })()}
                    </td>
                    <td className="px-1 py-1"><PaperModeToggle value={r.mode ?? 'written'} disabled={!canManage} onChange={(v) => setRow(i, { mode: v })} /></td>
                    <td className="px-1 py-1"><Input type="date" className="h-8" disabled={!canManage} value={r.date} onChange={(e) => setRow(i, { date: e.target.value })} /></td>
                    <td className="px-1 py-1"><Input type="time" className="h-8 w-28" disabled={!canManage} value={r.startTime} onChange={(e) => setRow(i, { startTime: e.target.value })} /></td>
                    <td className="px-1 py-1"><Input type="number" min="5" className="h-8 w-20" disabled={!canManage} value={r.durationMinutes} onChange={(e) => setRow(i, { durationMinutes: e.target.value })} /></td>
                    <td className="px-1 py-1"><Input type="number" min="1" className="h-8 w-20" disabled={!canManage} value={r.totalMarks} onChange={(e) => setRow(i, { totalMarks: e.target.value })} /></td>
                    <td className="px-1 py-1"><Input type="number" min="0" step="any" className="h-8 w-16" placeholder="0" disabled={!canManage} value={r.attMarks ?? ''} onChange={(e) => setRow(i, { attMarks: e.target.value })} /></td>
                    <td className="px-1 py-1"><Input type="number" min="0" step="any" className="h-8 w-16" placeholder="0" disabled={!canManage} value={r.perfMarks ?? ''} onChange={(e) => setRow(i, { perfMarks: e.target.value })} /></td>
                    <td className="px-1 py-1"><Input type="number" min="0" className="h-8 w-20" placeholder="0" disabled={!canManage} value={r.objMarks} onChange={(e) => setRow(i, { objMarks: e.target.value })} /></td>
                    <td className="px-1 py-1"><Input type="number" min="1" max="100" step="any" className="h-8 w-20" disabled={!canManage} value={r.passPercent} placeholder={data.schoolExam?.passPercent != null ? String(data.schoolExam.passPercent) : ''} onChange={(e) => setRow(i, { passPercent: e.target.value })} /></td>
                    <td className="px-1 py-1">{canManage && <Button type="button" size="xs" variant="ghost" onClick={() => setRows((x) => x.filter((_, n) => n !== i))}><Trash2 className="size-3.5" /></Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canManage && (
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setRows((x) => [...x, blankPaper()])}><Plus className="mr-1 size-4" />Add paper</Button>
              <Button type="button" variant="outline" onClick={() => setAddOpen(true)}><Plus className="mr-1 size-4" />Add exam subject</Button>
              <Button type="button" disabled={busy} onClick={save}>{busy ? 'Saving…' : `Save for ${current.classes.length} class(es)`}</Button>
            </div>
          )}
          <AddExamSubjectDialog open={addOpen} onClose={() => setAddOpen(false)} campusId={current.classes[0]?.campusId}
            addable={subjects.filter((x) => !rows.some((r) => r.subjectId === String(x.id)))}
            parents={[...new Map(current.classes.flatMap((c) => c.timetableSubjects).filter((x) => data.allSubjects.some((s) => s.id === x.id && s.usedFor === 'both')).map((x) => [x.id, x])).values()].sort((a, b) => a.name.localeCompare(b.name))}
            onAdded={(x) => {
              setAddOpen(false)
              setExtraSubjects((e) => (e.some((y) => y.id === x.id) ? e : [...e, x]))
              setRows((rs) => [...rs.filter((r) => r.subjectId), { ...blankPaper(), subjectId: String(x.id), mode: guessPaperMode(x.name) }])
              if (gapsOf(x.id).length) setAskFor({ id: x.id, name: x.name })
            }} />
          {askFor && (
            <MarkerLinesDialog key={askFor.id} open onClose={() => setAskFor(null)} lines={linesFor(askFor.id)}
              title={`Who enters the marks of ${askFor.name}?`}
              description={`${levelText(current)}, both campuses. Each section: its timetable teacher, a teacher of that campus or the exam office.`}
              onSave={(list) => {
                setChoices((m) => {
                  const next = new Map(m)
                  for (const c of list) next.set(markerKey(askFor.id, c.sectionId), { mode: c.mode, staffId: c.staffId })
                  return next
                })
                setAskFor(null)
              }} />
          )}
        </div>
      )}
    </div>
  )
}

function RollNumbersTab({ id, levels }) {
  const ability = useAbility(AbilityContext)
  const canManage = ability.can('manage', 'SchoolExam')
  const [stamp, setStamp] = useState(0)
  const q = useFeeQuery(`school-exam-cands|${id}|${stamp}`, () => svc.schoolCandidatesService(id))
  const [show, setShow] = useState('all')
  const [genOpen, setGenOpen] = useState(false)
  const cands = (q.data?.candidates ?? []).filter((c) => show === 'all' || String(c.level) === show)
  // ticked students (kept while "Show" changes): print only them
  const keyOf = (c) => `${c.examId}-${c.enrollmentId}`
  const [picked, setPicked] = useState(() => new Set())
  const pickedRows = (q.data?.candidates ?? []).filter((c) => picked.has(keyOf(c)))
  const allShownPicked = cands.length > 0 && cands.every((c) => picked.has(keyOf(c)))
  const togglePick = (k) => setPicked((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const toggleShown = () => setPicked((p) => { const n = new Set(p); for (const c of cands) { if (allShownPicked) n.delete(keyOf(c)); else n.add(keyOf(c)) } return n })
  const { print, portal } = usePrintJob()
  const [printing, setPrinting] = useState(false)
  // Admit cards (roll no slips) of the students shown, BOTH campuses in one print: each campus's
  // cards with its own exam papers, letterhead and admit card design (Cards → Printouts).
  const printAdmitCards = async (list = cands) => {
    if (list.some((c) => !c.rollNo)) toast.warning('Some students have no roll number yet')
    setPrinting(true)
    const byExam = new Map()
    for (const c of list) {
      if (!byExam.has(c.examId)) byExam.set(c.examId, { campusId: c.campusId, campusName: c.campusName, list: [] })
      byExam.get(c.examId).list.push(c)
    }
    const blocks = []
    for (const [examId, g] of byExam) {
      const [ex, design, brand] = await Promise.all([
        getExamService(g.campusId, examId), printDesignService(g.campusId, 'admit_card'), getSheetBrandingService(g.campusId),
      ])
      if (!ex.success) { setPrinting(false); toast.error(`${g.campusName}: ${ex.message}`); return }
      const exam = ex.data.exam
      const papersByClass = new Map((exam.classes ?? []).map((c) => [c.id, c.papers]))
      const tpl = design.success ? { ...design.data, design: resolvePrintDesign(design.data, 'admit_card') } : null
      blocks.push(tpl?.design
        ? <CardPrint key={examId} design={tpl.design} cards={g.list.map((c) => ({ key: `${examId}-${c.enrollmentId}`, data: admitCardData(tpl.common ?? {}, exam, c, papersByClass.get(c.classGroupId) ?? []) }))} />
        : <AdmitCardsPrint key={examId} exam={exam} candidates={g.list} papersByClass={papersByClass} titleUrl={brand.success ? brand.data.branding?.titleUrl : null} signs={tpl?.common} />)
    }
    setPrinting(false)
    print(<>{blocks}</>, 'portrait')
  }
  const levelLabel = (v) => (v === 'all' ? 'All classes' : levelText(levels.find((l) => String(l.level) === v) ?? { classes: [] }))
  const sort = useTableSort(cands, {
    roll: (c) => c.rollNo, name: (c) => c.student?.fullName, gr: (c) => c.student?.grNo,
    cls: (c) => `${c.className} ${c.sectionName ?? ''}`, campus: (c) => c.campusName,
  })
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Show</span>
        <Select value={show} onValueChange={setShow}>
          <SelectTrigger className="h-8 w-72"><SelectValue>{levelLabel}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {levels.map((l) => <SelectItem key={l.level} value={String(l.level)}>{levelText(l)}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="text-muted-foreground">{cands.length} student(s) · {cands.filter((c) => c.rollNo).length} with a roll number</span>
        {canManage && (
          <Button type="button" size="sm" className="ml-auto" disabled={!q.data} onClick={() => setGenOpen(true)}>
            <Wand2 className="mr-1 size-3.5" />Give roll numbers
          </Button>
        )}
        {pickedRows.length > 0 ? (
          <>
            <Button type="button" size="sm" className={canManage ? '' : 'ml-auto'} disabled={printing} onClick={() => printAdmitCards(pickedRows)}>
              <Printer className="mr-1 size-3.5" />{printing ? 'Preparing…' : `Print ticked (${pickedRows.length})`}
            </Button>
            <Button type="button" size="sm" variant="ghost" className="px-2" onClick={() => setPicked(new Set())} title="Untick everyone">
              <X className="size-3.5" /><span className="sr-only">Clear the ticks</span>
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="outline" className={canManage ? '' : 'ml-auto'} disabled={!cands.length || printing} onClick={() => printAdmitCards()}
            title="Tick students in the list to print only them">
            <Printer className="mr-1 size-3.5" />{printing ? 'Preparing…' : `Print admit cards (${cands.length})`}
          </Button>
        )}
      </div>
      {portal}
      {genOpen && (
        <SchoolRollDialog id={id} levels={levels} all={q.data?.candidates ?? []} prefix={q.data?.schoolExam?.rollPrefix ?? ''} levelLabel={levelLabel}
          onClose={() => setGenOpen(false)} onDone={() => setStamp((n) => n + 1)} />
      )}
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {cands.length > 0 && (
        <div className="max-h-[60vh] overflow-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card"><tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="w-8 py-2 pl-3"><Checkbox checked={allShownPicked} onCheckedChange={toggleShown} aria-label={allShownPicked ? 'Untick the students shown' : 'Tick every student shown'} /></th>
              <SortHead sort={sort} k="roll" className="px-3 py-2 font-medium">Roll No</SortHead><SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead><SortHead sort={sort} k="gr" className="px-3 py-2 font-medium">GR No</SortHead>
              <SortHead sort={sort} k="cls" className="px-3 py-2 font-medium">Class</SortHead><SortHead sort={sort} k="campus" className="px-3 py-2 font-medium">Campus</SortHead>
            </tr></thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((c) => (
                <tr key={`${c.examId}-${c.enrollmentId}`} className={picked.has(keyOf(c)) ? 'bg-primary/5' : ''}>
                  <td className="py-1.5 pl-3"><Checkbox checked={picked.has(keyOf(c))} onCheckedChange={() => togglePick(keyOf(c))} aria-label={`Tick ${c.student?.fullName ?? 'student'} for printing`} /></td>
                  <td className="px-3 py-1.5 font-mono">{c.rollNo ?? <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-3 py-1.5">{c.student?.fullName}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{c.student?.grNo}</td>
                  <td className="px-3 py-1.5"><RichText text={classLabelText(c.className, c.sectionName)} ordinal /></td>
                  <td className="px-3 py-1.5 text-xs">{c.campusName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// Same choices as one campus's "Give roll numbers" (RollNumbersPage): numbering, for which classes
// (all, or one class level = that class on every campus), first number; renumber all or only the
// students without one. Numbers stay unique across both campuses (server).
function SchoolRollDialog({ id, levels, all, prefix, levelLabel, onClose, onDone }) {
  const [mode, setMode] = useState('classwise')
  const [scope, setScope] = useState('all')
  const [start, setStart] = useState('1001')
  const [saving, setSaving] = useState(false)
  const rows = scope === 'all' ? all : all.filter((c) => String(c.level) === scope)
  const without = rows.filter((c) => !c.rollNo).length
  const firstClass = scope === 'all' ? levels[0]?.classes[0]?.name : levels.find((l) => String(l.level) === scope)?.classes[0]?.name
  const sample = mode === 'grno' ? 'their GR No.' : mode === 'classwise' ? `${prefix}${/^\d+$/.test(firstClass ?? '') ? firstClass : '3'}01` : `${prefix}${start || 1001}`
  const run = async (overwrite) => {
    setSaving(true)
    const r = await svc.schoolRollNumbersService(id, {
      mode, overwrite, ...(mode === 'running' ? { start: Number(start) || 1001 } : {}),
      ...(scope !== 'all' ? { level: Number(scope) } : {}),
    })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    const clashes = r.data.clashes ?? []
    toast.success(`${r.data.made ?? 0} roll number(s) given (both campuses)`)
    if (clashes.length) toast.warning(`Already used by another student, left empty: ${clashes.slice(0, 5).join(', ')}${clashes.length > 5 ? ' …' : ''}`)
    onClose()
    onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Give roll numbers: both campuses</DialogTitle>
          <DialogDescription>{prefix ? `Numbers start with “${prefix}”. ` : ''}e.g. {sample} · never the same number twice across the campuses</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            {ROLL_MODES.map((m) => (
              <label key={m.value} className={`flex cursor-pointer gap-2 rounded-lg border px-3 py-2 text-sm ${mode === m.value ? 'border-primary bg-primary/5' : 'border-border'}`}>
                <input type="radio" name="school-roll-mode" className="mt-1" checked={mode === m.value} onChange={() => setMode(m.value)} />
                <span><b>{m.label}</b><span className="block text-xs text-muted-foreground">{m.hint}</span></span>
              </label>
            ))}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="shrink-0">For</span>
            <Select value={scope} onValueChange={(v) => v && setScope(v)}>
              <SelectTrigger className="h-8 min-w-0 flex-1 [&_[data-slot=select-value]]:truncate"><SelectValue>{levelLabel}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {levels.map((l) => <SelectItem key={l.level} value={String(l.level)}>{levelText(l)}</SelectItem>)}
              </SelectContent>
            </Select>
            {mode === 'running' && (
              <span className="flex shrink-0 items-center gap-2">
                <span className="whitespace-nowrap">first number</span>
                <Input className="h-8 w-24" type="number" min="1" value={start} onChange={(e) => setStart(e.target.value)} />
              </span>
            )}
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" disabled={saving || !rows.length} onClick={() => run(true)} title="Gives everyone (in the chosen classes, both campuses) a new number">
            Renumber {scope === 'all' ? 'all' : 'these classes'} ({rows.length})
          </Button>
          <Button type="button" disabled={saving || without === 0} onClick={() => run(false)}>
            Only students without one ({without})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ResultsTab({ id, se, levels, level, update }) {
  const withPapers = levels.filter((l) => l.classes.some((c) => c.papers.length))
  const lv = level ?? (withPapers[0] ? String(withPapers[0].level) : null)
  const q = useFeeQuery(lv !== null ? `school-results|${id}|${lv}` : null, () => svc.schoolResultsService(id, lv))
  const { print, portal } = usePrintJob()
  const branding = useSheetBranding(useCampusScope().campusId) // the title of the campus last worked on
  const d = q.data
  const sort = useTableSort(d?.rows, {
    spos: (r) => r.schoolPosition, roll: (r) => r.rollNo, name: (r) => r.student?.fullName, cls: (r) => `${r.className} ${r.sectionName ?? ''}`,
    campus: (r) => r.campusName, marks: (r) => r.obtained, pct: (r) => Number(r.percent), grade: (r) => (r.grade ? Number(r.percent) : null),
    result: (r) => r.result, cpos: (r) => r.classPosition,
  })
  const table = (forPrint) => d && (
    <table className={cn('w-full', forPrint ? 'border-collapse text-[10px] text-black' : 'text-sm')}>
      <thead><tr className={cn('text-left', forPrint ? 'border-b border-black' : 'border-b border-border text-xs text-muted-foreground')}>
        {[['spos', 'School pos.'], ['roll', 'Roll No'], ['name', 'Student'], ['cls', 'Class'], ['campus', 'Campus'], ['marks', 'Marks'], ['pct', '%'], ['grade', 'Grade'], ['result', 'Result'], ['cpos', 'Class pos.']].map(([k, h]) => <SortHead key={k} sort={forPrint ? null : sort} k={k} className="px-2 py-1.5 font-medium">{h}</SortHead>)}
      </tr></thead>
      <tbody className={forPrint ? '' : 'divide-y divide-border'}>
        {sort.rows.map((r) => (
          <tr key={`${r.campusId}-${r.enrollmentId}`} className={forPrint ? 'border-b border-black/30' : ''}>
            <td className="px-2 py-1 font-semibold">{r.schoolPosition ?? '—'}</td>
            <td className="px-2 py-1 font-mono">{r.rollNo ?? ''}</td>
            <td className="px-2 py-1">{r.student?.fullName}</td>
            <td className="px-2 py-1"><RichText text={classLabelText(r.className, r.sectionName)} ordinal /></td>
            <td className="px-2 py-1">{r.campusName}</td>
            <td className="px-2 py-1 tabular-nums">{r.obtained} / {r.max}</td>
            <td className="px-2 py-1 tabular-nums">{r.percent}</td>
            <td className="px-2 py-1">{r.grade ?? ''}</td>
            <td className={cn('px-2 py-1', !forPrint && r.result === 'fail' && 'text-red-600', !forPrint && r.result === 'pending' && 'text-muted-foreground')}>{r.result === 'pass' ? 'Pass' : r.result === 'fail' ? 'Fail' : 'Pending'}</td>
            <td className="px-2 py-1">{r.classPosition ?? ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
  const current = levels.find((l) => String(l.level) === String(lv))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={lv ?? ''} onValueChange={(v) => update({ level: v })}>
          <SelectTrigger className="h-8 w-80"><SelectValue>{(v) => levelText(levels.find((l) => String(l.level) === v) ?? { classes: [] }) || 'Choose a class'}</SelectValue></SelectTrigger>
          <SelectContent>{withPapers.map((l) => <SelectItem key={l.level} value={String(l.level)}>{levelText(l)}</SelectItem>)}</SelectContent>
        </Select>
        {d && <span className="text-sm text-muted-foreground">{d.summary.students} students · {d.summary.passed} passed · {d.summary.failed} failed{d.summary.pending ? ` · ${d.summary.pending} pending` : ''}</span>}
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!d?.rows.length}
          onClick={() => print(<div className="fee-page report-print space-y-2"><ReportTitle titleUrl={branding.titleUrl} branding={branding} /><h2 className="text-base font-bold">{se.name} · Result of {current ? levelText(current) : ''} (both campuses)</h2>{table(true)}</div>)}>
          <Printer className="mr-1.5 size-3.5" />Print
        </Button>
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {d && (d.rows.length ? <div className="overflow-x-auto rounded-2xl border border-border bg-card">{table(false)}</div>
        : <p className="text-sm text-muted-foreground">No students in these classes.</p>)}
      <p className="text-xs text-muted-foreground">School position = over both campuses (passed students, by percentage then marks). Class position = within the student&apos;s own class.</p>
      {portal}
    </div>
  )
}

function GazetteTab({ id, se }) {
  const q = useFeeQuery(`school-gazette|${id}`, () => svc.schoolGazetteService(id))
  const { print, portal } = usePrintJob()
  const branding = useSheetBranding(useCampusScope().campusId) // the title of the campus last worked on
  const d = q.data
  const body = (forPrint) => d && (
    <div className={cn('space-y-3', forPrint && 'fee-page report-print text-[10px] text-black')}>
      {forPrint && <ReportTitle titleUrl={branding.titleUrl} branding={branding} />}
      {forPrint && <h2 className="text-base font-bold">{se.name} · School gazette (both campuses)</h2>}
      <p className={forPrint ? '' : 'text-sm'}>
        <b>{d.totals.students}</b> students · <b>{d.totals.passed}</b> passed · <b>{d.totals.failed}</b> failed{d.totals.pending ? ` · ${d.totals.pending} pending` : ''}
        {d.totals.passPercent != null && <> · pass rate <b>{d.totals.passPercent}%</b></>}
      </p>
      <table className={cn('w-full', forPrint ? 'border-collapse' : 'text-sm')}>
        <thead><tr className={cn('text-left', forPrint ? 'border-b border-black' : 'border-b border-border text-xs text-muted-foreground')}>
          {['Class', 'Campus', 'Students', 'Passed', 'Failed', 'Pending', 'Pass %', 'Average %', 'School toppers'].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}
        </tr></thead>
        <tbody>
          {d.levels.map((l) => [
            ...l.campuses.map((c, i) => (
              <tr key={`${l.level}-${c.campusId}`} className={forPrint ? '' : 'border-t border-border'}>
                <td className="px-2 py-1">{i === 0 ? <RichText text={classNameText(c.className)} ordinal /> : ''}</td>
                <td className="px-2 py-1">{c.campusName}</td>
                <td className="px-2 py-1">{c.summary.students}</td>
                <td className="px-2 py-1">{c.summary.passed}</td>
                <td className="px-2 py-1">{c.summary.failed}</td>
                <td className="px-2 py-1">{c.summary.pending}</td>
                <td className="px-2 py-1">{c.summary.passPercent ?? '—'}</td>
                <td className="px-2 py-1">{c.summary.average ?? '—'}</td>
                <td />
              </tr>
            )),
            <tr key={`${l.level}-all`} className={cn('font-semibold', forPrint ? 'border-b border-black' : 'border-b-2 border-border bg-muted/40')}>
              <td className="px-2 py-1" />
              <td className="px-2 py-1">Both campuses</td>
              <td className="px-2 py-1">{l.combined.students}</td>
              <td className="px-2 py-1">{l.combined.passed}</td>
              <td className="px-2 py-1">{l.combined.failed}</td>
              <td className="px-2 py-1">{l.combined.pending}</td>
              <td className="px-2 py-1">{l.combined.passPercent ?? '—'}</td>
              <td className="px-2 py-1">{l.combined.average ?? '—'}</td>
              <td className="px-2 py-1 font-normal">{l.toppers.map((t) => `${t.position}. ${t.name} (${t.campusName}, ${t.percent}%)`).join('; ') || '—'}</td>
            </tr>,
          ])}
        </tbody>
      </table>
    </div>
  )
  return (
    <div className="space-y-3">
      <div className="flex">
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!d} onClick={() => print(body(true), 'landscape')}><Printer className="mr-1.5 size-3.5" />Print gazette</Button>
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {d && <div className="overflow-x-auto rounded-2xl border border-border bg-card p-3">{body(false)}</div>}
      <p className="text-xs text-muted-foreground">Each campus&apos;s own gazette (with every student) stays in that campus&apos;s Examination → Gazette.</p>
      {portal}
    </div>
  )
}
