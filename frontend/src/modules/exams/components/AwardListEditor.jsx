import { useMemo, useRef, useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, ClipboardCheck, Clock, ExternalLink, FileUp, Lock, Printer, Unlock, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import DocumentScanner from '@/components/scan/DocumentScanner'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { getAwardListService, saveAwardListService, unlockAwardListService, uploadAnswerSheetService, removeAnswerSheetService } from '../services/exams.service'
import { removeExtraSheetService } from '../services/examExtras.service'
import { pagesProblem, sheetPagesText } from '../utils/sheetPages'
import { longDate, marksText } from '../utils/examFormat'
import { Stat } from './Bits'
import { AnswerSheetCoversPrint, AwardListPrint } from './PrintSheets'
import CardPrint from '@/modules/cards/components/CardPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import { answerCoverData } from '@/modules/cards/utils/printoutData'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const ATT = [
  { value: 'present', short: 'P', label: 'Present' },
  { value: 'absent', short: 'A', label: 'Absent' },
  { value: 'exempt', short: 'Ex', label: 'Exempt' },
]

const round2 = (n) => Math.round(n * 100) / 100
const bad = (v, max) => v !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > max)
// The marks of one draft row. A paper in two parts (Objective / Oral + Subjective) needs both
// boxes: { m: total | null, partial: one box only, invalid: out of range }.
const markOf = (d, paper) => {
  if (!paper.split) return { m: d.marks === '' ? null : Number(d.marks), partial: false, invalid: bad(d.marks, paper.totalMarks) }
  const invalid = bad(d.obj, paper.objMarks) || bad(d.subj, paper.subjMarks)
  if (d.obj === '' && d.subj === '') return { m: null, partial: false, invalid }
  if (d.obj === '' || d.subj === '') return { m: null, partial: true, invalid }
  return { m: round2(Number(d.obj) + Number(d.subj)), partial: false, invalid }
}

// The daily register decides P / A (user's rule, Dec 2026): a student in the register of the
// paper's day has a locked Present / Absent; only Ex (exempt from this paper) can be set here.
// Without a register line (register not taken) P / A / Ex are marked on the list.
const registerAtt = (reg) => (reg && (reg.status === 'absent' || reg.status === 'leave') ? 'absent' : 'present')
const isOff = (att) => att === 'absent' || att === 'exempt'

const toDraft = (students) => Object.fromEntries(students.map((s) => [s.enrollmentId, {
  attendance: s.attendance,
  marks: s.marks === null || s.marks === undefined ? '' : String(s.marks),
  obj: s.objMarks === null || s.objMarks === undefined ? '' : String(s.objMarks),
  subj: s.subjMarks === null || s.subjMarks === undefined ? '' : String(s.subjMarks),
  remarks: s.remarks ?? '',
}]))

// The marks sheet of one paper for one section. Teachers (their subjects) and the exam office
// type the marks; Absent / Exempt instead of marks. Save keeps a draft; Submit locks the list
// (every student needs marks or Absent / Exempt); only the exam office can unlock it.
export default function AwardListEditor({ paperId, sectionId, onBack }) {
  const { campusId, exam, printer, branding, can } = useOutletContext()
  // answer sheet covers in the design chosen in Cards & certificates → Printouts (none = built-in)
  const coverDesign = usePrintDesign(campusId, 'answer_cover')
  const q = useFeeQuery(`${campusId}|al|${exam.id}|${paperId}|${sectionId}`, () => getAwardListService(campusId, exam.id, paperId, sectionId))
  const list = q.data?.list
  const [draft, setDraft] = useState(null)
  const [draftFor, setDraftFor] = useState(null)
  if (list && draftFor !== list) { setDraftFor(list); setDraft(toDraft(list.students)) }
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [unlockOpen, setUnlockOpen] = useState(false)
  // Checked answer sheets: one hidden file input, aimed at a student before it opens.
  const fileRef = useRef(null)
  const [sheetFor, setSheetFor] = useState(null)
  const [sheetBusy, setSheetBusy] = useState(null)
  const [sheetScan, setSheetScan] = useState(null)

  const total = list?.paper.totalMarks ?? 0
  const pass = list?.paper.passMarks ?? 0
  const stats = useMemo(() => {
    if (!list || !draft) return null
    let entered = 0; let absent = 0; let exempt = 0; let failed = 0; let badCount = 0
    const values = []
    for (const s of list.students) {
      const d = draft[s.enrollmentId]
      if (d.attendance === 'absent') { absent += 1; entered += 1; continue }
      if (d.attendance === 'exempt') { exempt += 1; entered += 1; continue }
      const r = markOf(d, list.paper)
      if (r.invalid) { badCount += 1; continue }
      if (r.m === null) continue
      const m = r.m
      entered += 1
      values.push(m)
      if (m < pass) failed += 1
    }
    return {
      entered, absent, exempt, failed, bad: badCount, missing: list.students.length - entered - badCount,
      average: values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100 : null,
      highest: values.length ? Math.max(...values) : null,
    }
  }, [list, draft, pass])
  const dirty = list && draft && JSON.stringify(draft) !== JSON.stringify(toDraft(list.students))
  // sort by serial / roll / sheet no / name (not by marks: rows must not jump while marks are typed)
  const sort = useTableSort(list?.students, {
    sno: (s) => s.serialNo, roll: (s) => s.rollNo, sheet: (s) => s.answerSheetNo, name: (s) => s.student.fullName,
  })

  if (q.loading) return <Skeleton className="h-80 w-full rounded-2xl" />
  if (q.error) {
    return (
      <div className="space-y-3">
        <Button type="button" size="sm" variant="ghost" onClick={onBack}><ArrowLeft className="mr-1 size-3.5" />Back to award lists</Button>
        <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
      </div>
    )
  }
  if (!list || !draft) return null
  const editable = list.editable
  // marks, attendance and remarks only once the paper is over
  const marksOpen = list.marksOpen !== false
  // oral paper: no answer sheets (step 42); sheet numbers are written by the hall supervisor
  const written = list.paper.mode !== 'oral'
  const markEditable = editable && marksOpen

  const set = (id, patch) => setDraft((d) => ({ ...d, [id]: { ...d[id], ...patch } }))
  // a student in the register (list still open) has a locked P / A
  const regOf = (s) => (editable && s.register ? registerAtt(s.register) : null)
  const setAttendance = (s, value) => {
    const id = s.enrollmentId
    const cur = draft[id]
    // clicking the chosen one again clears it (back to the register's P / A when there is one)
    const next = cur.attendance === value ? regOf(s) : value
    set(id, { attendance: next, ...(isOff(next) ? { marks: '', obj: '', subj: '' } : {}) })
  }
  const markRestPresent = () => setDraft((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.attendance ? v : { ...v, attendance: 'present' }])))

  const save = async (submit) => {
    setSaving(true)
    const records = list.students.map((s) => {
      const d = draft[s.enrollmentId]
      const split = list.paper.split
      const hasMarks = split ? d.obj !== '' || d.subj !== '' : d.marks !== ''
      const present = d.attendance === 'present' || (!d.attendance && hasMarks)
      return {
        enrollmentId: s.enrollmentId,
        attendance: d.attendance ?? (hasMarks ? 'present' : null),
        marks: present && !split && hasMarks ? Number(d.marks) : null,
        ...(split ? { objMarks: present && d.obj !== '' ? Number(d.obj) : null, subjMarks: present && d.subj !== '' ? Number(d.subj) : null } : {}),
        remarks: d.remarks.trim() || null,
      }
    })
    const result = await saveAwardListService(campusId, exam.id, paperId, { sectionId, records, submit })
    setSaving(false)
    setConfirm(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(submit ? 'Award list submitted' : 'Marks saved')
    q.setData(result.data)
  }

  const canSheets = marksOpen && exam.status !== 'published' && (list.editable || list.status === 'submitted') && can('enter', 'ExamMarks')
  // ONE file per student: the answer sheet (4 pages) + its continuation sheets (double 4, single 2),
  // the page count must match the Exam hall entry (`sheetPages`, step 57; the server checks too)
  const pickSheet = (enrollmentId) => { setSheetFor({ enrollmentId }); fileRef.current?.click() }
  // Update just that student's sheet; marks typed but not saved stay as they are.
  const patchSheet = (enrollmentId, answerSheet) => {
    const next = { ...list, students: list.students.map((st) => (st.enrollmentId === enrollmentId ? { ...st, answerSheet } : st)) }
    setDraftFor(next)
    q.setData({ list: next })
  }
  // photos of the checked sheet go through the scanner first (several photos = one PDF)
  // checked copies of the extra (continuation) sheets; the typed sheet numbers stay as they are
  const patchExtra = (enrollmentId, { extraSheets, extraSheetFiles }) => {
    const next = { ...list, students: list.students.map((st) => (st.enrollmentId === enrollmentId ? { ...st, extraSheets, extraSheetFiles } : st)) }
    setDraftFor(next)
    q.setData({ list: next })
  }
  const sendSheet = async (enrollmentId, file) => {
    if (file.size > 10 * 1024 * 1024) { toast.error('At most 10 MB'); return }
    setSheetBusy(enrollmentId)
    const fd = new FormData()
    fd.append('file', file)
    const result = await uploadAnswerSheetService(campusId, exam.id, paperId, enrollmentId, fd)
    setSheetBusy(null)
    if (!result.success) { toast.error(result.message, { duration: 10000 }); return }
    toast.success('Answer sheet attached')
    patchSheet(enrollmentId, result.data.answerSheet)
  }
  const needOf = (enrollmentId) => {
    const p = list.students.find((x) => x.enrollmentId === enrollmentId)?.sheetPages
    return p ? { count: p.expected, text: sheetPagesText(p), problem: (n) => pagesProblem(p, n) } : null
  }
  const uploadSheet = (e) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    if (!files.length || !sheetFor) return
    const photos = files.filter((f) => f.type.startsWith('image/'))
    if (photos.length) { setSheetScan({ key: Date.now(), files: photos, enrollmentId: sheetFor.enrollmentId }); return }
    sendSheet(sheetFor.enrollmentId, files[0])
  }
  const removeExtra = async (enrollmentId, index) => {
    setSheetBusy(enrollmentId)
    const result = await removeExtraSheetService(campusId, exam.id, paperId, enrollmentId, index)
    setSheetBusy(null)
    if (!result.success) { toast.error(result.message); return }
    patchExtra(enrollmentId, result.data)
  }
  const removeSheet = async (enrollmentId) => {
    setSheetBusy(enrollmentId)
    const result = await removeAnswerSheetService(campusId, exam.id, paperId, enrollmentId)
    setSheetBusy(null)
    if (!result.success) { toast.error(result.message); return }
    patchSheet(enrollmentId, null)
  }

  const focusNext = (index) => {
    const el = document.querySelector(`[data-mark-index="${index + 1}"]`)
    if (el) { el.focus(); el.select?.() }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onBack}><ArrowLeft className="mr-1 size-3.5" />Back to award lists</Button>
        <div className="min-w-0">
          <p className="font-semibold">
            {list.paper.subject} · <RichText text={classLabelText(list.paper.className, list.section.name)} ordinal />
          </p>
          <p className="text-xs text-muted-foreground">
            Total {list.paper.totalMarks}{list.paper.split ? ` (Obj / Oral ${list.paper.objMarks} + Subj. ${list.paper.subjMarks})` : list.paper.objMarks > 0 ? ' (Obj / Oral)' : ''} · pass {list.paper.passMarks} · {list.paper.date ? longDate(list.paper.date) : 'date not set'}
            {list.teachers.length > 0 && <> · <RichText text={list.teachers.join(', ')} /></>}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-1">
          {list.canUnlock && (
            <Button type="button" size="sm" variant="outline" onClick={() => setUnlockOpen(true)}><Unlock className="mr-1 size-3.5" />Unlock</Button>
          )}
          {written && <Button type="button" size="sm" variant="ghost"
            onClick={() => printer.print(coverDesign.design
              ? <CardPrint design={coverDesign.design} cards={list.students.map((s) => ({ key: s.enrollmentId, data: answerCoverData(coverDesign.common, list, s) }))} />
              : <AnswerSheetCoversPrint list={list} titleUrl={branding.titleUrl} />, 'portrait')}>
            <Printer className="mr-1 size-3.5" />Answer sheet covers
          </Button>}
          <Button type="button" size="sm" variant="ghost" disabled={dirty}
            title={dirty ? 'Save first' : 'Print the award list'}
            onClick={() => printer.print(<AwardListPrint list={list} titleUrl={branding.titleUrl} />, 'portrait')}>
            <Printer className="mr-1 size-3.5" />Print
          </Button>
        </div>
      </div>

      {!editable && (
        <Alert>
          <Lock className="size-4" />
          <AlertDescription>
            {list.lockReason}
            {list.status === 'submitted' && list.submittedAt && ` Submitted ${new Date(list.submittedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}${list.submittedBy ? ` by ${list.submittedBy}` : ''}.`}
          </AlertDescription>
        </Alert>
      )}
      {editable && list.exam?.attendanceFromRegister === false && (
        <Alert>
          <ClipboardCheck className="size-4" />
          <AlertDescription>This exam does not use the daily register: every student is Present unless you mark them Absent (A) or Exempt (Ex) here.</AlertDescription>
        </Alert>
      )}
      {editable && list.exam?.attendanceFromRegister !== false && list.register?.date && (
        <Alert>
          <ClipboardCheck className="size-4" />
          <AlertDescription>
            {list.register.status
              ? <>Attendance is the daily register of {longDate(list.register.date)}{list.register.status === 'draft' ? ' (not submitted yet)' : ''}: absent or on leave there = Absent here, and it cannot be changed on this list (only Ex, exempt from this paper). An absent student gets no answer sheet, sheet numbers or marks.</>
              : <>The daily register of {longDate(list.register.date)} is not taken yet. Attendance fills in from it once the form master marks it (open this list again); until then mark P / A here.</>}
          </AlertDescription>
        </Alert>
      )}
      {editable && !marksOpen && (
        <Alert>
          <Clock className="size-4" />
          <AlertDescription>
            {list.marksClosedReason}{written ? ' The hall supervisor writes the answer sheet numbers on the Exam hall page.' : ''}
          </AlertDescription>
        </Alert>
      )}
      {written ? (
        <p className="text-xs text-muted-foreground">Answer sheet and continuation sheet numbers are written by the supervisor of the student&apos;s exam hall (Examination → Exam hall); they show here read-only.</p>
      ) : (
        <p className="text-xs text-muted-foreground">Oral paper: no answer sheets.</p>
      )}
      {editable && list.unlockReason && list.status === 'draft' && (
        <Alert><AlertDescription>Unlocked by the exam office: {list.unlockReason}</AlertDescription></Alert>
      )}

      {stats && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          <Stat label="Entered" value={`${stats.entered}/${list.students.length}`} tone={stats.missing ? null : 'good'} />
          <Stat label="Absent" value={stats.absent} />
          <Stat label="Exempt" value={stats.exempt} />
          <Stat label="Below pass" value={stats.failed} tone={stats.failed ? 'bad' : null} />
          <Stat label="Average" value={stats.average ?? '—'} />
          <Stat label="Highest" value={stats.highest ?? '—'} />
        </div>
      )}

      <input ref={fileRef} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={uploadSheet} />
      {sheetScan && (
        <DocumentScanner key={sheetScan.key} open initialFiles={sheetScan.files} maxBytes={9.5 * 1024 * 1024}
          name={`answer-sheet-${list.students.find((x) => x.enrollmentId === sheetScan.enrollmentId)?.rollNo ?? sheetScan.enrollmentId}`}
          needPages={needOf(sheetScan.enrollmentId)}
          onClose={() => setSheetScan(null)}
          onDone={(file) => { const { enrollmentId: id } = sheetScan; setSheetScan(null); sendSheet(id, file) }} />
      )}
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              {[['sno', 'S.No.'], ['roll', 'Roll'], ...(written ? [['sheet', 'Sheet no.'], ['', 'Continuation sheet nos.']] : []), ['name', 'Student'],
                ...(list.paper.split ? [`Obj / Oral (/${list.paper.objMarks})`, `Subj. (/${list.paper.subjMarks})`, `Total (/${total})`] : [`Marks (/${total})`]).map((h) => ['', h]),
                ['', 'Attendance'], ['', 'Remarks'], ...(written ? [['', 'Answer sheet']] : [])].map(([k, h]) => <SortHead key={h} sort={sort} k={k} className="px-3 py-2 font-medium">{h}</SortHead>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sort.rows.map((s, i) => {
              const d = draft[s.enrollmentId]
              const { m, partial, invalid } = markOf(d, list.paper)
              const below = m !== null && !invalid && m < pass
              const off = isOff(d.attendance)
              const reg = regOf(s)
              const partBox = (field, max, idx, label) => (
                <td className="px-3 py-1.5">
                  {markEditable ? (
                    <Input data-mark-index={idx} type="number" inputMode="decimal" min="0" max={max} step="any" aria-label={label}
                      className={cn('h-8 w-20', bad(d[field], max) && 'border-destructive')} value={d[field]} disabled={off}
                      onChange={(e) => set(s.enrollmentId, { [field]: e.target.value, ...(e.target.value !== '' && !d.attendance ? { attendance: 'present' } : {}) })}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); focusNext(idx) } }} />
                  ) : <span>{d.attendance === 'present' && d[field] !== '' ? marksText(Number(d[field])) : '—'}</span>}
                  {bad(d[field], max) && <p className="text-[11px] text-destructive">0 to {max}</p>}
                </td>
              )
              return (
                <tr key={s.enrollmentId} className={cn(d.attendance === 'absent' && 'bg-red-50/60 dark:bg-red-950/20')}>
                  <td className="px-3 py-1.5 text-muted-foreground">{s.serialNo ?? i + 1}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{s.rollNo ?? ''}</td>
                  {written && <>
                    <td className="px-3 py-1.5">
                      <span className="font-mono text-xs">{off ? <span className="font-sans text-muted-foreground">{d.attendance === 'absent' ? 'Absent' : 'Exempt'}</span> : (s.answerSheetNo || '—')}</span>
                      {off && editable && s.answerSheetNo && <p className="text-[11px] text-amber-700 dark:text-amber-400">No. {s.answerSheetNo} goes on Save</p>}
                    </td>
                    <td className="px-3 py-1.5">
                      {off || !(s.extraSheetNos ?? []).length ? <span className="text-xs text-muted-foreground">—</span> : (
                        <div className="flex max-w-40 flex-wrap gap-1">{s.extraSheetNos.map((n) => {
                          const single = (s.singleSheetNos ?? []).includes(n)
                          return <span key={n} title={single ? 'Single sheet (2 pages)' : 'Double sheet (4 pages)'} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{n}{single && <span className="ml-0.5 font-sans text-[10px] font-semibold text-amber-700 dark:text-amber-400">S</span>}</span>
                        })}</div>
                      )}
                    </td>
                  </>}
                  <td className="px-3 py-1.5">
                    <p className="font-medium">{s.student.fullName}</p>
                    <p className="text-xs text-muted-foreground">{s.student.fatherName}</p>
                  </td>
                  {list.paper.split ? (
                    <>
                      {partBox('obj', list.paper.objMarks, i * 2, 'Objective / Oral marks')}
                      {partBox('subj', list.paper.subjMarks, i * 2 + 1, 'Subjective marks')}
                      <td className="px-3 py-1.5">
                        <span className={cn('font-semibold', below && 'text-red-600 dark:text-red-400')}>{d.attendance === 'present' && m !== null ? marksText(m) : '—'}</span>
                        {partial && <p className="text-[11px] text-amber-700 dark:text-amber-400">both parts needed</p>}
                      </td>
                    </>
                  ) : (
                    <td className="px-3 py-1.5">
                      {markEditable ? (
                        <Input
                          data-mark-index={i}
                          type="number" inputMode="decimal" min="0" max={total} step="any"
                          className={cn('h-8 w-24', invalid && 'border-destructive', below && 'text-red-600 dark:text-red-400')}
                          value={d.marks}
                          disabled={d.attendance === 'absent' || d.attendance === 'exempt'}
                          onChange={(e) => set(s.enrollmentId, { marks: e.target.value, ...(e.target.value !== '' && !d.attendance ? { attendance: 'present' } : {}) })}
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); focusNext(i) } }}
                        />
                      ) : (
                        <span className={cn('font-semibold', below && 'text-red-600 dark:text-red-400')}>
                          {d.attendance === 'present' ? marksText(m) : '—'}
                        </span>
                      )}
                      {invalid && <p className="text-[11px] text-destructive">0 to {total}</p>}
                    </td>
                  )}
                  <td className="px-3 py-1.5">
                    <div className="flex gap-1">
                      {ATT.map((a) => (
                        <button key={a.value} type="button" disabled={!markEditable || (reg && a.value !== 'exempt')}
                          title={reg && a.value !== 'exempt' ? 'From the daily register: cannot be changed here' : a.label}
                          onClick={() => setAttendance(s, a.value)}
                          className={cn('h-7 min-w-8 rounded-md border px-1.5 text-xs font-medium',
                            d.attendance === a.value
                              ? a.value === 'absent' ? 'border-red-500 bg-red-500 text-white' : a.value === 'exempt' ? 'border-slate-500 bg-slate-500 text-white' : 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-border text-muted-foreground',
                            (!markEditable || (reg && a.value !== 'exempt')) && 'cursor-default',
                            reg && a.value !== 'exempt' && d.attendance !== a.value && 'opacity-40')}>
                          {a.short}
                        </button>
                      ))}
                    </div>
                    {s.register && (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                        {reg && <Lock className="size-3" />}
                        Register: {s.register.label}{s.register.remarks ? ` (${s.register.remarks})` : ''}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-1.5">
                    {markEditable
                      ? <Input className="h-8 w-48" maxLength={255} value={d.remarks} onChange={(e) => set(s.enrollmentId, { remarks: e.target.value })} placeholder={d.attendance === 'exempt' ? 'Reason' : ''} />
                      : <span className="text-xs">{d.remarks}</span>}
                  </td>
                  {written && <td className="px-3 py-1.5">
                    {off && !s.answerSheet ? <span className="text-xs text-muted-foreground">No answer sheet</span> : s.answerSheet ? (
                      <span className="inline-flex items-center gap-1 text-xs">
                        <a href={s.answerSheet.url} target="_blank" rel="noreferrer" className="inline-flex max-w-32 items-center gap-1 truncate text-primary hover:underline">
                          <ExternalLink className="size-3 shrink-0" />{s.answerSheet.name || 'Open'}
                        </a>
                        {canSheets && (
                          <button type="button" title="Remove" disabled={sheetBusy === s.enrollmentId} onClick={() => removeSheet(s.enrollmentId)}><X className="size-3" /></button>
                        )}
                      </span>
                    ) : canSheets && !off ? (
                      <div>
                        <Button type="button" size="xs" variant="ghost" disabled={sheetBusy === s.enrollmentId} onClick={() => pickSheet(s.enrollmentId)}>
                          <FileUp className="mr-1 size-3.5" />{sheetBusy === s.enrollmentId ? 'Uploading…' : 'Attach'}
                        </Button>
                        {s.sheetPages && <p className="px-2 text-[10px] text-muted-foreground" title={sheetPagesText(s.sheetPages)}>{s.sheetPages.expected} pages in one file</p>}
                      </div>
                    ) : <span className="text-xs text-muted-foreground">—</span>}
                    {(s.extraSheetFiles ?? []).map((f, x) => (
                      <span key={f.url} className="mt-0.5 flex items-center gap-1 text-xs">
                        <a href={f.url} target="_blank" rel="noreferrer" className="inline-flex max-w-32 items-center gap-1 truncate text-primary hover:underline">
                          <ExternalLink className="size-3 shrink-0" />Extra {x + 1}
                        </a>
                        {canSheets && <button type="button" title="Remove" disabled={sheetBusy === s.enrollmentId} onClick={() => removeExtra(s.enrollmentId, x)}><X className="size-3" /></button>}
                      </span>
                    ))}
                  </td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {editable && (
        <div className="flex flex-wrap items-center gap-2">
          {marksOpen && list.students.some((s) => !draft[s.enrollmentId].attendance) && <Button type="button" size="sm" variant="ghost" onClick={markRestPresent}>Mark the rest present</Button>}
          <p className="text-xs text-muted-foreground">{marksOpen ? 'Enter moves to the next student. P / A come from the daily register; Ex = exempt from this paper.' : 'Marks open once the paper is over.'}</p>
          <div className="ml-auto flex gap-2">
            <Button type="button" size="sm" variant="outline" disabled={saving || !dirty || stats?.bad > 0} onClick={() => save(false)}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            {marksOpen && (
              <Button type="button" size="sm" disabled={saving || stats?.bad > 0 || stats?.missing > 0} onClick={() => setConfirm(true)}
                title={stats?.missing ? 'Every student needs marks, or Absent / Exempt' : ''}>
                Submit award list
              </Button>
            )}
          </div>
        </div>
      )}

      <Dialog open={confirm} onOpenChange={(o) => !o && !saving && setConfirm(false)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Submit the award list?</DialogTitle>
            <DialogDescription>
              {list.students.length} students · {stats?.absent} absent · {stats?.exempt} exempt · {stats?.failed} below the pass marks.
              After submitting, only the exam office can unlock it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={saving} onClick={() => setConfirm(false)}>Check again</Button>
            <Button type="button" disabled={saving} onClick={() => save(true)}>{saving ? 'Submitting…' : 'Submit'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <UnlockDialog open={unlockOpen} onClose={() => setUnlockOpen(false)}
        onUnlock={async (reason) => {
          const result = await unlockAwardListService(campusId, exam.id, paperId, { sectionId, reason })
          if (!result.success) { toast.error(result.message); return false }
          toast.success('Award list unlocked: the teacher can change it again')
          q.setData(result.data)
          return true
        }} />
    </div>
  )
}

function UnlockDialog({ open, onClose, onUnlock }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Unlock this award list?</DialogTitle>
          <DialogDescription>The teacher can change the marks again and must submit it again.</DialogDescription>
        </DialogHeader>
        <Input value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} placeholder="Reason (e.g. re-checking of paper)" />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" disabled={saving} onClick={async () => {
            setSaving(true)
            const ok = await onUnlock(reason)
            setSaving(false)
            if (ok) { setReason(''); onClose() }
          }}>Unlock</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
