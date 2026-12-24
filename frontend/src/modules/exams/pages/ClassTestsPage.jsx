import { useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Ban, ClipboardEdit, Pencil, Plus, Printer, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import {
  cancelClassTestService, classTestMarksService, classTestOptionsService, classTestsService, createClassTestService,
  deleteClassTestService, saveClassTestMarksService, updateClassTestService,
} from '../services/examExtras.service'
import { Empty, FieldLabel } from '../components/Bits'
import { clock, marksText, shortDate } from '../utils/examFormat'

const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return toLocalDateString(d) }
const pairKey = (p) => `${p.classGroupId}-${p.sectionId}-${p.subjectId}`

// Examination → Class tests & quizzes (step 38): a temporary schedule every teacher keeps for their
// own classes (timetable pairs), outside the exams. The exam office sees / arranges for everyone.
// A test may tell the class's students (an announcement until the test day); marks after the test.
// URL: `from`, `to` (default today .. +30 days), `test` = the marks of one test.
export default function ClassTestsPage() {
  const { campusId, can, printer, branding } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const today = toLocalDateString()
  const from = params.get('from') ?? today
  const to = params.get('to') ?? addDays(today, 30)
  const set = (k, v) => { const n = new URLSearchParams(params); if (v === null) n.delete(k); else n.set(k, v); setParams(n) }
  const opts = useFeeQuery(campusId ? `${campusId}|ct-options` : null, () => classTestOptionsService(campusId))
  const q = useFeeQuery(campusId ? `${campusId}|class-tests|${from}|${to}` : null, () => classTestsService(campusId, { from, to }))
  const [editing, setEditing] = useState(null) // {} = new, test = edit
  const [cancelling, setCancelling] = useState(null)
  const testId = Number(params.get('test')) || null
  const pairs = opts.data?.pairs ?? []
  const tests = q.data?.tests ?? []

  const remove = async (t) => {
    if (!window.confirm(`Delete "${t.title}"? Its announcement goes too.`)) return
    const r = await deleteClassTestService(campusId, t.id)
    if (!r.success) return toast.error(r.message)
    toast.success('Deleted'); q.reload()
  }

  if (testId) return <MarksEditor campusId={campusId} testId={testId} printer={printer} branding={branding} onBack={() => { set('test', null); q.reload() }} />

  const printList = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '194mm' }}>
      {branding.titleUrl && <img src={branding.titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '26mm' }} />}
      <h1 className="mb-2 text-center text-lg font-bold uppercase">Class tests &amp; quizzes · {shortDate(from)} to {shortDate(to)}</h1>
      <table className="w-full border-collapse text-xs">
        <thead><tr>{['Date', 'Time', 'Class', 'Subject', 'Test', 'Teacher', 'Marks'].map((h) => <th key={h} className="border border-black px-1.5 py-1 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {tests.filter((t) => t.status === 'scheduled').map((t) => (
            <tr key={t.id}>
              <td className="border border-black px-1.5 py-1">{shortDate(t.date)}</td>
              <td className="border border-black px-1.5 py-1">{t.startTime ? clock(t.startTime) : ''}</td>
              <td className="border border-black px-1.5 py-1"><RichText text={classLabelText(t.className, t.sectionName)} ordinal /></td>
              <td className="border border-black px-1.5 py-1">{t.subject}</td>
              <td className="border border-black px-1.5 py-1">{t.kindLabel}: {t.title}{t.topic ? ` (${t.topic})` : ''}</td>
              <td className="border border-black px-1.5 py-1">{t.teacher}</td>
              <td className="border border-black px-1.5 py-1">{t.totalMarks ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>,
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-card p-3">
        <div className="space-y-1"><FieldLabel>From</FieldLabel><Input type="date" className="h-8 w-40" value={from} onChange={(e) => set('from', e.target.value)} /></div>
        <div className="space-y-1"><FieldLabel>To</FieldLabel><Input type="date" className="h-8 w-40" value={to} min={from} onChange={(e) => set('to', e.target.value)} /></div>
        <p className="pb-1.5 text-xs text-muted-foreground">Tests and quizzes outside the exams. {opts.data?.canManage ? 'The exam office arranges for any class.' : 'You arrange them for the classes you teach.'}</p>
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={!tests.length} onClick={printList}><Printer className="mr-1 size-3.5" />Print</Button>
          <Button type="button" size="sm" disabled={!pairs.length} onClick={() => setEditing({})}><Plus className="mr-1 size-3.5" />Arrange a test</Button>
        </div>
      </div>
      {opts.data && !pairs.length && <Alert><AlertDescription>You have no class + subject in the timetable, so you cannot arrange a test.</AlertDescription></Alert>}
      {(q.loading || opts.loading) && <Skeleton className="h-40 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !tests.length && <Empty>No tests or quizzes in these days.</Empty>}
      {tests.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
              {['Date', 'Class', 'Subject', 'Test', 'Teacher', 'Marks', ''].map((h, i) => <th key={i} className="px-3 py-2 font-medium">{h}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-border">
              {tests.map((t) => {
                const past = t.date < today
                return (
                  <tr key={t.id} className={t.status === 'cancelled' ? 'opacity-60' : ''}>
                    <td className="px-3 py-2 whitespace-nowrap">{shortDate(t.date)}{t.startTime && <p className="text-xs text-muted-foreground">{clock(t.startTime)}{t.durationMinutes ? ` · ${t.durationMinutes} min` : ''}</p>}</td>
                    <td className="px-3 py-2"><RichText text={classLabelText(t.className, t.sectionName)} ordinal /></td>
                    <td className="px-3 py-2">{t.subject}</td>
                    <td className="px-3 py-2">
                      <p className="font-medium">{t.title} <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal uppercase">{t.kindLabel}</span></p>
                      {t.topic && <p className="text-xs text-muted-foreground">{t.topic}</p>}
                      {t.status === 'cancelled' && <p className="text-xs text-red-600">Cancelled{t.cancelReason ? `: ${t.cancelReason}` : ''}</p>}
                    </td>
                    <td className="px-3 py-2 text-xs">{t.teacher}</td>
                    <td className="px-3 py-2 text-xs">{t.totalMarks ?? '—'}{t.marked > 0 && <p className="text-muted-foreground">{t.marked} marked</p>}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        {t.status === 'scheduled' && t.date <= today && t.canChange && (
                          <Button type="button" size="xs" variant="outline" onClick={() => set('test', String(t.id))}><ClipboardEdit className="mr-1 size-3" />Marks</Button>
                        )}
                        {!t.canChange && can('read', 'ClassTest') && t.marked > 0 && (
                          <Button type="button" size="xs" variant="ghost" onClick={() => set('test', String(t.id))}>Marks</Button>
                        )}
                        {t.canChange && t.status === 'scheduled' && !past && <Button type="button" size="icon-xs" variant="ghost" title="Edit" onClick={() => setEditing(t)}><Pencil className="size-3.5" /></Button>}
                        {t.canChange && t.status === 'scheduled' && !t.marked && <Button type="button" size="icon-xs" variant="ghost" title="Cancel the test" onClick={() => setCancelling(t)}><Ban className="size-3.5" /></Button>}
                        {t.canChange && !t.marked && <Button type="button" size="icon-xs" variant="ghost" title="Delete (a mistake)" onClick={() => remove(t)}><Trash2 className="size-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <TestDialog campusId={campusId} pairs={pairs} canManage={opts.data?.canManage} test={editing.id ? editing : null} today={today}
        onClose={() => setEditing(null)} onDone={() => { setEditing(null); q.reload() }} />}
      {cancelling && <CancelDialog campusId={campusId} test={cancelling} onClose={() => setCancelling(null)} onDone={() => { setCancelling(null); q.reload() }} />}
    </div>
  )
}

function TestDialog({ campusId, pairs, canManage, test, today, onClose, onDone }) {
  const [f, setF] = useState(() => ({
    pair: test ? `${test.classGroupId}-${test.sectionId}-${test.subjectId}` : (pairs.length === 1 ? pairKey(pairs[0]) : ''),
    staffId: test?.staffId ? String(test.staffId) : '',
    kind: test?.kind ?? 'test', title: test?.title ?? '', topic: test?.topic ?? '', date: test?.date ?? today,
    startTime: test?.startTime ?? '', durationMinutes: test?.durationMinutes ? String(test.durationMinutes) : '',
    totalMarks: test?.totalMarks ? String(test.totalMarks) : '', tellStudents: test ? false : true,
  }))
  const [busy, setBusy] = useState(false)
  const up = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }))
  const pair = pairs.find((p) => pairKey(p) === f.pair)
  const pairText = (p) => `${classLabelText(p.className, p.sectionName)} · ${p.subject}`
  const save = async () => {
    const body = {
      kind: f.kind, title: f.title.trim(), topic: f.topic.trim(), date: f.date, startTime: f.startTime || null,
      durationMinutes: f.durationMinutes ? Number(f.durationMinutes) : null, totalMarks: f.totalMarks ? Number(f.totalMarks) : null,
      tellStudents: f.tellStudents,
    }
    if (!test) Object.assign(body, { classGroupId: pair.classGroupId, sectionId: pair.sectionId, subjectId: pair.subjectId, ...(canManage && f.staffId ? { staffId: Number(f.staffId) } : {}) })
    setBusy(true)
    const r = test ? await updateClassTestService(campusId, test.id, body) : await createClassTestService(campusId, body)
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(test ? 'Saved' : 'Test arranged')
    onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{test ? 'Change the test' : 'Arrange a test or quiz'}</DialogTitle>
          <DialogDescription>Not on a day the class has an exam paper, and not at the same time as another test of the class.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {test ? (
            <p className="text-sm"><RichText text={classLabelText(test.className, test.sectionName)} ordinal /> · {test.subject}</p>
          ) : (
            <div className="space-y-1">
              <FieldLabel>Class and subject</FieldLabel>
              <Select value={f.pair} onValueChange={(v) => setF((x) => ({ ...x, pair: v, staffId: '' }))}>
                <SelectTrigger className="w-full"><SelectValue>{() => (pair ? <RichText text={pairText(pair)} ordinal /> : 'Choose')}</SelectValue></SelectTrigger>
                <SelectContent>{pairs.map((p) => <SelectItem key={pairKey(p)} value={pairKey(p)}><RichText text={pairText(p)} ordinal /></SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {!test && canManage && pair && pair.teachers.length > 1 && (
            <div className="space-y-1">
              <FieldLabel>Teacher</FieldLabel>
              <Select value={f.staffId} onValueChange={up('staffId')}>
                <SelectTrigger className="w-full"><SelectValue>{() => pair.teachers.find((t) => String(t.id) === f.staffId)?.name ?? 'The subject teacher'}</SelectValue></SelectTrigger>
                <SelectContent>{pair.teachers.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <FieldLabel>Kind</FieldLabel>
              <Select value={f.kind} onValueChange={up('kind')}>
                <SelectTrigger className="w-full"><SelectValue>{() => (f.kind === 'quiz' ? 'Quiz' : 'Class test')}</SelectValue></SelectTrigger>
                <SelectContent><SelectItem value="test">Class test</SelectItem><SelectItem value="quiz">Quiz</SelectItem></SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1"><FieldLabel>Title</FieldLabel><Input value={f.title} onChange={up('title')} maxLength={150} placeholder="e.g. Chapter 3 test" /></div>
          </div>
          <div className="space-y-1"><FieldLabel>Topic / syllabus (optional)</FieldLabel><Textarea rows={2} value={f.topic} onChange={up('topic')} maxLength={2000} /></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="col-span-2 space-y-1"><FieldLabel>Date</FieldLabel><Input type="date" value={f.date} min={today} onChange={up('date')} /></div>
            <div className="space-y-1"><FieldLabel>Starts</FieldLabel><Input type="time" value={f.startTime} onChange={up('startTime')} /></div>
            <div className="space-y-1"><FieldLabel>Minutes</FieldLabel><Input type="number" min={5} max={600} value={f.durationMinutes} onChange={up('durationMinutes')} /></div>
          </div>
          <div className="grid grid-cols-2 items-end gap-2">
            <div className="space-y-1"><FieldLabel>Total marks (optional)</FieldLabel><Input type="number" min={1} max={1000} value={f.totalMarks} onChange={up('totalMarks')} /></div>
            <label className="flex items-center gap-2 pb-2 text-sm"><Switch checked={f.tellStudents} onCheckedChange={up('tellStudents')} />{test ? 'Tell the students again' : "Tell the class's students"}</label>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Close</Button>
          <Button type="button" disabled={busy || !f.title.trim() || !f.date || (!test && !pair)} onClick={save}>{busy ? 'Saving…' : test ? 'Save' : 'Arrange'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CancelDialog({ campusId, test, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    const r = await cancelClassTestService(campusId, test.id, { reason })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success('Test cancelled'); onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Cancel "{test.title}"?</DialogTitle>
          <DialogDescription>The students' announcement says it is cancelled. The test stays in the list.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1"><FieldLabel>Reason (optional)</FieldLabel><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} /></div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Keep it</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={go}>Cancel the test</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MarksEditor({ campusId, testId, printer, branding, onBack }) {
  const q = useFeeQuery(`${campusId}|ct-marks|${testId}`, () => classTestMarksService(campusId, testId))
  const [edits, setEdits] = useState({})
  const [busy, setBusy] = useState(false)
  const rows = useMemo(() => (q.data?.rows ?? []).map((r) => ({ ...r, ...edits[r.enrollmentId] })), [q.data, edits])
  const sort = useTableSort(rows, { no: (r) => r.classNo, name: (r) => r.student.fullName })
  const t = q.data?.test
  const canEdit = Boolean(t?.canChange) && q.data?.marksOpen
  const dirty = Object.keys(edits).length > 0
  const edit = (id, patch) => setEdits((x) => ({ ...x, [id]: { ...x[id], ...patch } }))
  const total = t?.totalMarks

  const save = async () => {
    const records = rows.filter((r) => edits[r.enrollmentId]).map((r) => ({
      enrollmentId: r.enrollmentId, attendance: r.attendance, marks: r.attendance === 'absent' || r.marks === '' ? null : r.marks, remarks: r.remarks ?? '',
    }))
    setBusy(true)
    const r = await saveClassTestMarksService(campusId, testId, { records })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success('Marks saved'); setEdits({}); q.reload()
  }
  const restPresent = () => rows.forEach((r) => { if (!r.attendance) edit(r.enrollmentId, { attendance: 'present' }) })

  const print = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '194mm' }}>
      {branding.titleUrl && <img src={branding.titleUrl} alt="" className="mb-2 w-full object-contain" style={{ maxHeight: '26mm' }} />}
      <h1 className="text-center text-lg font-bold uppercase">{t.kindLabel}: {t.title}</h1>
      <p className="mb-2 text-center text-sm"><RichText text={classLabelText(t.className, t.sectionName)} ordinal /> · {t.subject} · {shortDate(t.date)} · {t.teacher}{total ? ` · Total ${total}` : ''}</p>
      <table className="w-full border-collapse text-xs">
        <thead><tr>{['No.', 'Student', 'Father', 'Marks', 'Remarks'].map((h) => <th key={h} className="border border-black px-1.5 py-1 text-left">{h}</th>)}</tr></thead>
        <tbody>{sort.rows.map((r) => (
          <tr key={r.enrollmentId}>
            <td className="border border-black px-1.5 py-1">{r.classNo}</td>
            <td className="border border-black px-1.5 py-1">{r.student.fullName}</td>
            <td className="border border-black px-1.5 py-1">{r.student.fatherName}</td>
            <td className="border border-black px-1.5 py-1">{r.attendance === 'absent' ? 'Absent' : marksText(r.marks === '' ? null : r.marks)}</td>
            <td className="border border-black px-1.5 py-1">{r.remarks ?? ''}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>,
  )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={() => { if (!dirty || window.confirm('Leave without saving the marks?')) onBack() }}>← Back to the tests</Button>
        {t && <p className="font-semibold">{t.title} <span className="text-sm font-normal text-muted-foreground"><RichText text={classLabelText(t.className, t.sectionName)} ordinal /> · {t.subject} · {shortDate(t.date)}{total ? ` · out of ${total}` : ''}</span></p>}
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="outline" disabled={!t} onClick={print}><Printer className="mr-1 size-3.5" />Print</Button>
          {canEdit && <Button type="button" size="sm" variant="outline" onClick={restPresent}>Mark the rest present</Button>}
          {canEdit && <Button type="button" size="sm" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save marks'}</Button>}
        </div>
      </div>
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !q.data.marksOpen && <Alert><AlertDescription>Marks can be entered on the test day or later (not for a cancelled test).</AlertDescription></Alert>}
      {q.data?.summary && (
        <p className="text-xs text-muted-foreground">
          {q.data.summary.marked} of {q.data.summary.students} marked · {q.data.summary.absent} absent
          {q.data.summary.average !== null && ` · average ${q.data.summary.average} · highest ${q.data.summary.highest}`}
        </p>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
              <SortHead sort={sort} k="no" className="px-3 py-2 font-medium">No.</SortHead>
              <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
              <th className="px-3 py-2 font-medium">Present</th>
              <th className="px-3 py-2 font-medium">Marks{total ? ` (/${total})` : ''}</th>
              <th className="px-3 py-2 font-medium">Remarks</th>
            </tr></thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((r) => (
                <tr key={r.enrollmentId}>
                  <td className="px-3 py-1.5 text-xs">{r.classNo}</td>
                  <td className="px-3 py-1.5"><p className="font-medium">{r.student.fullName}</p><p className="text-xs text-muted-foreground">{r.student.fatherName}</p></td>
                  <td className="px-3 py-1.5">
                    <div className="flex gap-1">
                      {[['present', 'P'], ['absent', 'A']].map(([v, l]) => (
                        <Button key={v} type="button" size="xs" disabled={!canEdit} variant={r.attendance === v ? (v === 'absent' ? 'destructive' : 'default') : 'outline'}
                          onClick={() => edit(r.enrollmentId, { attendance: r.attendance === v ? null : v, ...(v === 'absent' ? { marks: null } : {}) })}>{l}</Button>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-1.5">
                    <Input type="number" min={0} max={total ?? undefined} step="0.5" className="h-8 w-24" disabled={!canEdit || r.attendance === 'absent'}
                      value={r.marks ?? ''} onChange={(e) => edit(r.enrollmentId, { marks: e.target.value, attendance: 'present' })} />
                  </td>
                  <td className="px-3 py-1.5"><Input className="h-8" disabled={!canEdit} value={r.remarks ?? ''} maxLength={255} onChange={(e) => edit(r.enrollmentId, { remarks: e.target.value })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
