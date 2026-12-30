import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Ban, Plus, Printer, Search, Trash2, UserX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'
import { candidatesService } from '../services/exams.service'
import {
  addExamFinesService, collectExamFineService, examFineOnFeeCardService, examFinesService, fineAbsenteesService, removeExamFineService, waiveExamFineService,
} from '../services/examExtras.service'
import { shortDate } from '../utils/examFormat'
import { Empty, FieldLabel, Stat } from '../components/Bits'
import StudentPicker from '../components/StudentPicker'
import ReportTitle from '@/components/print/ReportTitle'

const rs = (n) => `Rs ${Number(n ?? 0).toLocaleString('en-PK')}`
const STATUS = {
  unpaid: { label: 'Unpaid', className: 'text-amber-700 dark:text-amber-400' },
  paid: { label: 'Paid', className: 'text-emerald-700 dark:text-emerald-400' },
  waived: { label: 'Waived', className: 'text-muted-foreground' },
}

// Examination → Exam fines (step 38): the record of the exam's fines (absent from a paper, late,
// duplicate admit card, misconduct, lost answer sheet, other). Collect = into the campus cash
// book ("Exam fine"); waive with a reason (Campus Admin / admins); only an unpaid fine entered by
// mistake can be removed. "Fine the absentees" gives every student marked Absent on an award
// list one fine per paper (never twice). "Fee card" = the fine prints on the student's fee card.
export default function ExamFinesPage() {
  const { campusId, exam, can, printer, branding } = useOutletContext()
  const [status, setStatus] = useState('all')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(null) // 'one' | 'absent'
  const [waiving, setWaiving] = useState(null)
  const [busy, setBusy] = useState(null)
  const data = useFeeQuery(exam ? `${campusId}|exam-fines|${exam.id}|${status}` : null,
    () => examFinesService(campusId, exam.id, status === 'all' ? {} : { status }))
  const all = data.data?.fines ?? []
  const shown = all.filter((f) => !q.trim() || [f.student?.fullName, f.student?.grNo, f.rollNo].some((x) => String(x ?? '').toLowerCase().includes(q.trim().toLowerCase())))
  const sort = useTableSort(shown, {
    name: (f) => f.student?.fullName, cls: (f) => `${f.level ?? 0} ${f.className} ${f.sectionName ?? ''}`, roll: (f) => f.rollNo,
    kind: (f) => f.kindLabel, amount: (f) => f.amount, status: (f) => f.status, date: (f) => f.paidOn ?? f.createdAt, card: (f) => (f.onFeeCard ? 0 : 1),
  })
  if (!exam) return null
  const t = data.data?.totals

  const act = async (f, fn, done) => {
    setBusy(f.id)
    const r = await fn()
    setBusy(null)
    if (!r.success) return toast.error(r.message)
    toast.success(done)
    data.reload()
  }
  const collect = (f) => act(f, () => collectExamFineService(campusId, exam.id, f.id, {}), `${rs(f.amount)} collected into the cash book`)
  const toggleCard = (f) => act(f, () => examFineOnFeeCardService(campusId, exam.id, f.id, { onFeeCard: !f.onFeeCard }), f.onFeeCard ? 'Not printed on the fee card' : 'Prints on the fee card')
  const remove = (f) => act(f, () => removeExamFineService(campusId, exam.id, f.id), 'Fine removed')

  const table = (printing) => {
    const c = printing ? 'border border-black px-1.5 py-1' : 'px-3 py-2'
    return (
      <table className={printing ? 'w-full border-collapse text-xs' : 'w-full text-sm'}>
        <thead>
          <tr className={printing ? '' : 'border-b border-border text-left text-xs text-muted-foreground'}>
            {[['name', 'Student'], ['cls', 'Class'], ['roll', 'Roll'], ['kind', 'Fine for'], ['amount', 'Amount'], ['status', 'Status'], ['date', 'Date']].map(([k, h]) => (
              <SortHead key={k} sort={printing ? null : sort} k={k} className={`${c} text-left font-medium`}>{h}</SortHead>
            ))}
            {!printing && <SortHead sort={sort} k="card" className={`${c} whitespace-nowrap text-left font-medium`}>Fee card</SortHead>}
            {!printing && <th className={c} />}
          </tr>
        </thead>
        <tbody className={printing ? '' : 'divide-y divide-border'}>
          {sort.rows.map((f) => (
            <tr key={f.id}>
              <td className={c}><p className="font-medium">{f.student?.fullName}</p><p className="text-xs opacity-70">{f.student?.fatherName}{f.student?.grNo ? ` · GR ${f.student.grNo}` : ''}</p></td>
              <td className={`${c} whitespace-nowrap`}><RichText text={classLabelText(f.className, f.sectionName)} ordinal /></td>
              <td className={`${c} font-mono text-xs`}>{f.rollNo ?? ''}</td>
              <td className={c}>{f.kindLabel}{f.subject ? ` · ${f.subject}` : ''}{f.note ? <p className="text-xs opacity-70">{f.note}</p> : null}</td>
              <td className={`${c} whitespace-nowrap font-medium`}>{rs(f.amount)}</td>
              <td className={cn(c, 'font-medium', !printing && STATUS[f.status].className)}>
                {STATUS[f.status].label}
                {f.status === 'waived' && f.waiveReason && <p className="text-xs font-normal opacity-70">{f.waiveReason}</p>}
              </td>
              <td className={`${c} whitespace-nowrap text-xs`}>{shortDate(f.paidOn ?? String(f.createdAt ?? '').slice(0, 10))}</td>
              {!printing && (
                <td className={c}>
                  {f.status === 'waived' ? <span className="text-xs text-muted-foreground">Waived: not printed</span> : (
                    <Switch checked={f.onFeeCard} disabled={busy === f.id || !can('create', 'ExamFine')} onCheckedChange={() => toggleCard(f)} aria-label="Print on the fee card" />
                  )}
                </td>
              )}
              {!printing && (
                <td className={`${c} whitespace-nowrap text-right`}>
                  {f.status === 'unpaid' && can('collect', 'ExamFine') && <Button type="button" size="xs" disabled={busy === f.id} onClick={() => collect(f)}>Collect</Button>}
                  {f.status === 'unpaid' && can('waive', 'ExamFine') && <Button type="button" size="xs" variant="outline" className="ml-1" disabled={busy === f.id} onClick={() => setWaiving(f)}><Ban className="mr-1 size-3" />Waive</Button>}
                  {f.status === 'unpaid' && can('delete', 'ExamFine') && (
                    <Button type="button" size="icon-xs" variant="ghost" className="ml-1" title="Remove (entered by mistake)" disabled={busy === f.id} onClick={() => remove(f)}><Trash2 className="size-3.5" /></Button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  const print = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '194mm' }}>
      <ReportTitle titleUrl={branding.titleUrl} maxHeight="26mm" className="mb-2" />
      <h1 className="mb-1 text-center text-lg font-bold uppercase">Exam fines · {exam.name}</h1>
      {t && <p className="mb-2 text-center text-xs">Total {rs(t.total)} · paid {rs(t.paid)} · unpaid {rs(t.unpaid)} · waived {rs(t.waived)}</p>}
      {table(true)}
    </div>,
  )

  return (
    <div className="space-y-3">
      {t && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Fines" value={t.count} />
          <Stat label="Unpaid" value={rs(t.unpaid)} tone={t.unpaid ? 'warn' : null} />
          <Stat label="Collected" value={rs(t.paid)} tone={t.paid ? 'good' : null} />
          <Stat label="Waived" value={rs(t.waived)} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => (v === 'all' ? 'Every fine' : STATUS[v]?.label)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Every fine</SelectItem>
            {Object.entries(STATUS).map(([v, s]) => <SelectItem key={v} value={v}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="relative w-56">
          <Search className="absolute left-2 top-2 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, GR No, roll no" className="h-8 pl-8" />
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {can('create', 'ExamFine') && <Button type="button" size="sm" variant="outline" onClick={() => setAdding('absent')}><UserX className="mr-1 size-3.5" />Fine the absentees</Button>}
          {can('create', 'ExamFine') && <Button type="button" size="sm" onClick={() => setAdding('one')}><Plus className="mr-1 size-3.5" />Record a fine</Button>}
          <Button type="button" size="sm" variant="outline" disabled={!shown.length} onClick={print}><Printer className="mr-1 size-3.5" />Print</Button>
        </div>
      </div>
      {data.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {data.error && <Alert variant="destructive"><AlertDescription>{data.error}</AlertDescription></Alert>}
      {data.data && !shown.length && <Empty>No exam fines{status !== 'all' ? ' with this status' : ''}.</Empty>}
      {shown.length > 0 && <div className="overflow-x-auto rounded-2xl border border-border bg-card">{table(false)}</div>}

      {adding === 'one' && <AddFineDialog campusId={campusId} exam={exam} kinds={data.data?.kinds ?? []} onClose={() => setAdding(null)} onDone={() => { setAdding(null); data.reload() }} />}
      {adding === 'absent' && <AbsentDialog campusId={campusId} exam={exam} onClose={() => setAdding(null)} onDone={() => { setAdding(null); data.reload() }} />}
      {waiving && <WaiveDialog fine={waiving} onClose={() => setWaiving(null)}
        onWaive={async (reason) => { const f = waiving; setWaiving(null); await act(f, () => waiveExamFineService(campusId, exam.id, f.id, { reason }), 'Fine waived') }} />}
    </div>
  )
}

function AddFineDialog({ campusId, exam, kinds, onClose, onDone }) {
  const [picked, setPicked] = useState(new Set())
  const [kind, setKind] = useState('admit_card')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [paperId, setPaperId] = useState('none')
  const [onFeeCard, setOnFeeCard] = useState(true)
  const [busy, setBusy] = useState(false)
  const cands = useFeeQuery(`${campusId}|cands-fine|${exam.id}`, () => candidatesService(campusId, exam.id))
  const list = cands.data?.candidates ?? []
  const pickedClasses = new Set(list.filter((c) => picked.has(c.enrollmentId)).map((c) => c.classGroupId))
  const papers = pickedClasses.size === 1 ? (exam.classes ?? []).find((c) => pickedClasses.has(c.id))?.papers ?? [] : []
  const save = async () => {
    setBusy(true)
    const r = await addExamFinesService(campusId, exam.id, {
      enrollmentIds: [...picked], kind, amount: Number(amount), note, paperId: paperId === 'none' ? null : Number(paperId), onFeeCard,
    })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(`Fine recorded for ${picked.size} student(s)`)
    onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Record a fine</DialogTitle>
          <DialogDescription>The same fine for every student you tick.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {cands.loading ? <Skeleton className="h-48 w-full" /> : <StudentPicker candidates={list} picked={picked} onChange={setPicked} height="max-h-56" />}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <FieldLabel>Fine for</FieldLabel>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger className="h-9 w-full"><SelectValue>{(v) => kinds.find((k) => k.value === v)?.label ?? v}</SelectValue></SelectTrigger>
                <SelectContent>{kinds.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <FieldLabel>Amount (Rs)</FieldLabel>
              <Input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="space-y-1">
              <FieldLabel>Paper (optional)</FieldLabel>
              <Select value={String(paperId)} onValueChange={setPaperId} disabled={!papers.length}>
                <SelectTrigger className="h-9 w-full"><SelectValue>{(v) => (v === 'none' ? (papers.length ? 'No paper' : 'Tick students of one class') : papers.find((p) => String(p.id) === v)?.subject)}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No paper</SelectItem>
                  {papers.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.subject}{p.date ? ` · ${shortDate(p.date)}` : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <FieldLabel>Note (optional)</FieldLabel>
              <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} />
            </div>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox className="mt-0.5" checked={onFeeCard} onCheckedChange={(v) => setOnFeeCard(Boolean(v))} />
            <span>Print on the fee card<span className="block text-xs text-muted-foreground">Its own line on the student&apos;s fee card, paid or owed. You can change it later in the list.</span></span>
          </label>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !picked.size || !(Number(amount) > 0)} onClick={save}>Record</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AbsentDialog({ campusId, exam, onClose, onDone }) {
  const [onFeeCard, setOnFeeCard] = useState(true)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const r = await fineAbsenteesService(campusId, exam.id, { amount: Number(amount), onFeeCard })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(r.data.added ? `${r.data.added} fine(s) recorded${r.data.skipped ? ` (${r.data.skipped} already fined or left out)` : ''}` : 'Nobody new to fine: every absentee is already fined')
    onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Fine the absentees</DialogTitle>
          <DialogDescription>Every student marked <b>Absent</b> on an award list of {exam.name} gets this fine once per paper. Students already fined for that paper are skipped.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <FieldLabel>Fine per absent paper (Rs)</FieldLabel>
          <Input type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={onFeeCard} onCheckedChange={(v) => setOnFeeCard(Boolean(v))} />
          <span>Print on the fee card<span className="block text-xs text-muted-foreground">Its own line on the student&apos;s fee card, paid or owed. You can change it later in the list.</span></span>
        </label>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !(Number(amount) > 0)} onClick={save}>Fine them</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function WaiveDialog({ fine, onClose, onWaive }) {
  const [reason, setReason] = useState('')
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Waive {rs(fine.amount)}?</DialogTitle>
          <DialogDescription><RichText text={fine.student?.fullName ?? ''} /> · {fine.kindLabel}. The fine stays on record as waived.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1">
          <FieldLabel>Why is it waived?</FieldLabel>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} autoFocus />
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Keep it</Button>
          <Button type="button" disabled={!reason.trim()} onClick={() => onWaive(reason.trim())}>Waive</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
