import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import { listClassesService } from '@/modules/classes/services/classes.service'
import {
  enrollmentRecordsService, setEnrollmentStatusService, changeEnrollmentClassService, deleteEnrollmentService,
} from '../services/enrollments.service'

// Status words shown to people (withdrawn = left the school)
const STATUS_LABEL = { active: 'Active', withdrawn: 'Left school', transferred: 'Transferred', passed_out: 'Passed out', completed: 'Session completed' }

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const rs = (n) => `Rs ${Number(n || 0).toLocaleString('en-PK')}`
const QUICK_REASONS = ['Moved to another city', 'Joined another school', 'Fee issues', 'Family reasons', 'Moved to the other campus']

const who = (e) => e?.student?.full_name ?? 'this student'
const where = (e) => [e?.classGroup?.name, e?.section?.name].filter(Boolean).join(' ')

// what is tied to the enrollment (records, open fees, books out)
function useRecords(enrollment) {
  const [state, setState] = useState({ id: null, data: null, error: null })
  const id = enrollment?.id ?? null
  useEffect(() => {
    if (!id) return
    let live = true
    enrollmentRecordsService(id).then((r) => {
      if (live) setState({ id, data: r.success ? r.data : null, error: r.success ? null : r.message })
    })
    return () => { live = false }
  }, [id])
  return state.id === id ? state : { id, data: null, error: null }
}

function OpenItems({ info }) {
  if (!info || (!info.openChallans && !info.booksOut)) return null
  return (
    <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        {info.openChallans > 0 && <p>{info.openChallans} unpaid fee challan{info.openChallans === 1 ? '' : 's'}: {rs(info.feeOwed)} still owed. It stays on the Defaulters list; the accounts office closes the fee account (needed for the SLC) once it is paid.</p>}
        {info.booksOut > 0 && <p>{info.booksOut} library book{info.booksOut === 1 ? '' : 's'} not returned yet.</p>}
      </div>
    </div>
  )
}

// ── Left school / Transferred / back to Active ─────────────────────────────────
export function StatusDialog({ enrollment, initialStatus, onClose, onDone }) {
  const open = !!enrollment
  const toActive = enrollment?.status !== 'active'
  const { data: info } = useRecords(open && !toActive ? enrollment : null)
  const [status, setStatus] = useState(initialStatus || 'withdrawn')
  const [date, setDate] = useState(today())
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const save = async () => {
    setBusy(true); setError(null)
    const body = toActive ? { status: 'active' } : { status, date, reason: reason.trim() || null }
    const r = await setEnrollmentStatusService(enrollment.id, body)
    setBusy(false)
    if (!r.success) { setError(r.message); return }
    toast.success(toActive ? `${who(enrollment)} is active again` : `${who(enrollment)} marked "${STATUS_LABEL[status]}"`)
    onDone()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{toActive ? 'Set back to Active?' : 'Student leaving'}</DialogTitle>
          <DialogDescription>{who(enrollment)}{where(enrollment) ? ` · ${where(enrollment)}` : ''}</DialogDescription>
        </DialogHeader>

        {toActive ? (
          <div className="space-y-2 text-sm">
            <p>Now <b>{STATUS_LABEL[enrollment?.status]}</b>{enrollment?.left_on ? ` since ${enrollment.left_on}` : ''}{enrollment?.status_reason ? ` (${enrollment.status_reason})` : ''}.</p>
            <p className="text-muted-foreground">The student comes back into the class lists, the attendance register, the fee counter and exams, with all their earlier records.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[['withdrawn', 'Left school', 'Has left KPS'], ['transferred', 'Transferred', 'To the other campus or another school']].map(([v, label, hint]) => (
                <button key={v} type="button" aria-pressed={status === v} onClick={() => setStatus(v)}
                  className={`rounded-lg border p-2.5 text-left text-sm transition-colors ${status === v ? 'border-primary bg-primary/5' : 'border-border bg-card hover:bg-muted/50'}`}>
                  <span className="block font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
            <div className="space-y-1">
              <Label htmlFor="enr-left-on" className="text-xs">Date</Label>
              <Input id="enr-left-on" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="enr-reason" className="text-xs">Reason (optional)</Label>
              <Textarea id="enr-reason" rows={2} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="flex flex-wrap gap-1">
                {QUICK_REASONS.map((q) => (
                  <button key={q} type="button" onClick={() => setReason(q)} className="rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted">{q}</button>
                ))}
              </div>
            </div>
            <OpenItems info={info} />
            <p className="flex gap-1.5 text-xs text-muted-foreground"><CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
              Nothing is deleted: marks, roll numbers, DMCs, fees paid and attendance stay. The student only leaves the class lists, registers and fee counter. You can set them back to Active at any time.</p>
            {status === 'transferred' && <p className="text-xs text-muted-foreground">Moving to the other campus: after this, enroll the student there (Enrollments, that campus).</p>}
            <p className="text-xs text-muted-foreground">School leaving certificate (SLC) next: Fees → Clearance (SLC) → “Students who left”: clear the fees, close the fee account and return the library books, then “Issue SLC”.</p>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy || (!toActive && !date)}>
            {busy ? 'Saving…' : toActive ? 'Set back to Active' : `Mark "${STATUS_LABEL[status]}"`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Change class / section ─────────────────────────────────────────────────────
export function ChangeClassDialog({ enrollment, onClose, onDone }) {
  const open = !!enrollment
  const { data: info } = useRecords(enrollment)
  const [classes, setClasses] = useState({ key: null, list: [] })
  const [classId, setClassId] = useState('')
  const [sectionId, setSectionId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const key = enrollment ? `${enrollment.campus_id}|${enrollment.session_id}` : null

  useEffect(() => {
    if (!enrollment) return
    let live = true
    listClassesService(enrollment.campus_id, { sessionId: enrollment.session_id }).then((r) => {
      if (live) setClasses({ key: `${enrollment.campus_id}|${enrollment.session_id}`, list: r.success ? (r.data?.data ?? []) : [] })
    })
    return () => { live = false }
  }, [enrollment])

  const list = classes.key === key ? classes.list : null
  const cls = list?.find((c) => String(c.id) === classId)
  const named = (cls?.sections ?? []).filter((s) => s.name !== null)
  const marks = info?.records?.find((r) => r.key === 'examMarks')?.count ?? 0
  const classChanges = cls && cls.id !== enrollment?.class_group_id
  const ready = cls && (named.length === 0 || sectionId)

  const save = async () => {
    setBusy(true); setError(null)
    const r = await changeEnrollmentClassService(enrollment.id, { classGroupId: cls.id, sectionId: named.length ? Number(sectionId) : null })
    setBusy(false)
    if (!r.success) { setError(r.message); return }
    toast.success(`${who(enrollment)} moved to ${[cls.name, named.find((s) => String(s.id) === sectionId)?.name].filter(Boolean).join(' ')}`)
    onDone()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change class / section</DialogTitle>
          <DialogDescription>{who(enrollment)} · now in {where(enrollment) || '—'}</DialogDescription>
        </DialogHeader>
        {!list ? <Skeleton className="h-20 w-full" /> : (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Class</Label>
              <Select value={classId} onValueChange={(v) => { setClassId(v); setSectionId('') }}>
                <SelectTrigger className="w-full"><span>{cls?.name ?? 'Pick a class'}</span></SelectTrigger>
                <SelectContent>
                  {list.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Section</Label>
              <Select value={sectionId} onValueChange={setSectionId} disabled={!cls || named.length === 0}>
                <SelectTrigger className="w-full"><span>{!cls ? '—' : named.length === 0 ? 'No sections' : (named.find((s) => String(s.id) === sectionId)?.name ?? 'Pick a section')}</span></SelectTrigger>
                <SelectContent>
                  {named.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">The same enrollment moves: fees, roll numbers and attendance stay with the student. They get the next class no in the new section. Earlier attendance stays in the old section&apos;s registers.</p>
        {classChanges && marks > 0 && (
          <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>{marks} exam mark{marks === 1 ? '' : 's'} were entered in the old class&apos;s papers. They are kept but show only in the old class; moving back brings them back.</p>
          </div>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy || !ready}>{busy ? 'Moving…' : 'Move student'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Delete (only a wrong entry with nothing tied to it) ────────────────────────
export function DeleteDialog({ enrollment, onClose, onDone, onMarkLeft }) {
  const open = !!enrollment
  const { data: info, error: loadError } = useRecords(enrollment)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const remove = async () => {
    setBusy(true); setError(null)
    const r = await deleteEnrollmentService(enrollment.id)
    setBusy(false)
    if (!r.success) { setError(r.message); return }
    toast.success('Enrollment deleted')
    onDone()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete enrollment?</DialogTitle>
          <DialogDescription>{who(enrollment)}{where(enrollment) ? ` · ${where(enrollment)}` : ''}</DialogDescription>
        </DialogHeader>
        {!info && !loadError && <Skeleton className="h-16 w-full" />}
        {loadError && <p className="text-sm text-destructive">{loadError}</p>}
        {info && !info.canDelete && (
          <div className="space-y-2 text-sm">
            <p>This enrollment cannot be deleted. It has:</p>
            <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
              {info.records.map((r) => <li key={r.key}>{r.count} {r.label}</li>)}
            </ul>
            <p>If the student has left, mark them <b>Left school</b> or <b>Transferred</b>: nothing is lost and you can undo it. If the class is wrong, use <b>Change class / section</b>.</p>
          </div>
        )}
        {info?.canDelete && (
          <p className="text-sm">Nothing is recorded on this enrollment yet (no marks, fees, attendance or hand-ins), so it can be deleted as a wrong entry. The student record itself stays.</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          {info && !info.canDelete && enrollment?.status === 'active' && (
            <Button onClick={() => onMarkLeft(enrollment)}>Mark as Left instead</Button>
          )}
          {info?.canDelete && (
            <Button variant="destructive" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete wrong entry'}</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
