import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { CalendarDays, DoorOpen, Lock, Printer, Save, ShieldCheck, Wand2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { examHallService, saveExamHallService } from '../services/examExtras.service'
import { Empty } from '../components/Bits'
import SheetNos from '../components/SheetNos'
import { sheetNoText } from '../utils/sheetPages'
import { normalSerial } from '../utils/paperSerial'
import { clock, longDate, shortDate } from '../utils/examFormat'
import ReportTitle from '@/components/print/ReportTitle'

const SEAT = ['A', 'B', 'C']
const ROLE = { superintendent: 'Superintendent', deputy: 'Deputy superintendent' }
const keyOf = (r) => `${r.enrollmentId}-${r.paperId}`
const seatText = (seat, perDesk) => (seat ? `Row ${seat.row}, Desk ${seat.col}${perDesk > 1 ? ` (${SEAT[seat.seat - 1]})` : ''}` : '—')

// "1001" -> 1002 …, "A-099" -> "A-100": the next number of a sheet serial (null when it has none)
const nextSerial = (v, step) => {
  const m = String(v).match(/^(.*?)(\d+)$/)
  if (!m) return null
  const n = String(Number(m[2]) + step).padStart(m[2].length, '0')
  return `${m[1]}${n}`
}

// Examination → Exam hall (step 42): the supervisor on duty writes the answer sheet number and
// the continuation sheet numbers of each student seated in their hall on a paper day (only the
// classes with a WRITTEN paper that day). The superintendent and the deputy may write in every
// hall; the exam office reads. Absent (daily register) / exempt students get no sheet.
export default function ExamHallPage() {
  const { campusId, exam, printer, branding } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const asked = params.get('date') || ''
  const q = useFeeQuery(exam ? `${campusId}|hall|${exam.id}|${asked}` : null, () => examHallService(campusId, exam.id, asked || null))
  if (!exam) return null
  const data = q.data
  const setDate = (d) => setParams((p) => { const n = new URLSearchParams(p); n.set('date', d); return n }, { replace: true })

  return (
    <div className="space-y-4">
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {data && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {data.role && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"><ShieldCheck className="size-3.5" />{ROLE[data.role]}: every hall</span>}
            {!data.role && data.office && <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">Exam office: view only (the hall supervisors write the numbers)</span>}
          </div>
          {!data.days.length ? <Empty>No written paper of this exam has a date yet.</Empty> : (
            <div className="flex flex-wrap items-center gap-1.5">
              <CalendarDays className="size-4 text-muted-foreground" />
              {data.days.map((d) => (
                <button key={d.date} type="button" onClick={() => setDate(d.date)}
                  className={cn('relative rounded-full border px-2.5 py-1 text-xs', data.date === d.date ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted')}>
                  {shortDate(d.date)}
                  {d.myDuty && <span className="ml-1 inline-block size-1.5 rounded-full bg-emerald-500 align-middle" title="Your hall duty" />}
                </button>
              ))}
            </div>
          )}
          {data.date && (
            <p className="text-sm">
              <b>{longDate(data.date)}</b>
              {data.papers.length > 0 && <> · Written: {data.papers.map((p, i) => <span key={p.paperId}>{i ? ', ' : ''}<RichText text={classNameText(p.className)} ordinal /> {p.subject}{p.startTime ? ` (${clock(p.startTime)})` : ''}</span>)}</>}
              {data.oral.length > 0 && <span className="text-muted-foreground"> · Oral (no answer sheet): {data.oral.map((p, i) => <span key={p.paperId}>{i ? ', ' : ''}<RichText text={classNameText(p.className)} ordinal /> {p.subject}</span>)}</span>}
            </p>
          )}
          {data.date && !data.halls.length && (
            <Empty>{data.days.find((d) => d.date === data.date)?.myDuty || data.role || data.office ? 'No student sits a written paper in a hall on this day.' : 'You have no hall duty on this day.'}</Empty>
          )}
          {data.halls.map((h) => (
            <HallCard key={`${data.date}|${h.roomId ?? 'none'}|${JSON.stringify(h.rows.map((r) => [r.answerSheetNo, r.extraSheetNos, r.singleSheetNos]))}`}
              campusId={campusId} exam={exam} date={data.date} hall={h} copies={data.copies} printer={printer} branding={branding} onSaved={q.reload} />
          ))}
        </>
      )}
    </div>
  )
}

function HallCard({ campusId, exam, date, hall, copies, printer, branding, onSaved }) {
  const start = () => Object.fromEntries(hall.rows.map((r) => [keyOf(r), { sheet: r.answerSheetNo ?? '', nos: r.extraSheetNos ?? [], singles: r.singleSheetNos ?? [] }]))
  const [draft, setDraft] = useState(start)
  const [from, setFrom] = useState('')
  const [busy, setBusy] = useState(false)
  const base = start()
  const changed = hall.rows.filter((r) => {
    const d = draft[keyOf(r)]
    const b = base[keyOf(r)]
    return d.sheet.trim() !== b.sheet || JSON.stringify(d.nos) !== JSON.stringify(b.nos) || JSON.stringify(d.singles) !== JSON.stringify(b.singles)
  })
  const set = (k, patch) => setDraft((x) => ({ ...x, [k]: { ...x[k], ...patch } }))
  const writable = hall.rows.filter((r) => r.canWrite)
  // Papers answered on the question paper (step 74): their printed serial numbers nobody has yet,
  // here or in another hall
  const typed = new Set(hall.rows.filter((r) => r.answerOnPaper).map((r) => normalSerial(draft[keyOf(r)].sheet)).filter(Boolean))
  const mine = new Set(hall.rows.map((r) => r.enrollmentId))
  const freeOf = (paperId) => (copies?.[paperId] ?? []).filter((c) => (!c.enrollmentId || mine.has(c.enrollmentId)) && !typed.has(c.serialNo)).map((c) => c.serialNo)
  const serialProblem = (r) => {
    const v = draft[keyOf(r)].sheet.trim()
    if (!r.answerOnPaper || !v) return null
    const no = normalSerial(v)
    if (!no || !(copies?.[r.paperId] ?? []).some((c) => c.serialNo === no)) return 'Not a printed paper of this subject'
    return hall.rows.some((x) => x !== r && x.answerOnPaper && normalSerial(draft[keyOf(x)].sheet) === no) ? 'Written twice' : null
  }
  const onPaperRows = writable.some((r) => r.answerOnPaper)
  // number the empty boxes in seat order: 1001, 1002, … (separate answer sheets). A first number
  // that is a printed question paper numbers the students of that paper, from that number on.
  const fill = () => {
    const first = normalSerial(from)
    const paperId = first && Object.keys(copies ?? {}).find((id) => copies[id].some((c) => c.serialNo === first) && writable.some((r) => r.answerOnPaper && String(r.paperId) === id))
    if (paperId) {
      const free = freeOf(paperId).filter((no) => no >= first)
      const empty = writable.filter((r) => r.answerOnPaper && String(r.paperId) === paperId && !draft[keyOf(r)].sheet.trim())
      const next = { ...draft }
      empty.slice(0, free.length).forEach((r, i) => { next[keyOf(r)] = { ...next[keyOf(r)], sheet: free[i] } })
      setDraft(next)
      const n = Math.min(free.length, empty.length)
      if (empty.length > n) toast.warning(`${n} box(es) numbered, ${empty.length - n} left: no more printed papers from ${first} on`)
      else toast.success(n ? `${n} box(es) numbered` : 'No empty box to number')
      return
    }
    let n = 0
    const next = { ...draft }
    for (const r of writable) {
      if (r.answerOnPaper || next[keyOf(r)].sheet.trim()) continue
      const v = n === 0 ? from.trim() : nextSerial(from.trim(), n)
      if (!v) { toast.error('Start from a number, e.g. 1001 or A-0001'); return }
      next[keyOf(r)] = { ...next[keyOf(r)], sheet: v }
      n += 1
    }
    setDraft(next)
    toast.success(n ? `${n} box(es) numbered` : onPaperRows ? 'No empty answer sheet box. For the papers answered on the question paper start from a printed number, e.g. Q00001' : 'No empty box to number')
  }
  const save = async () => {
    setBusy(true)
    const r = await saveExamHallService(campusId, exam.id, {
      date,
      records: changed.map((x) => ({ enrollmentId: x.enrollmentId, paperId: x.paperId, answerSheetNo: draft[keyOf(x)].sheet.trim() || null, extraSheetNos: draft[keyOf(x)].nos, singleSheetNos: draft[keyOf(x)].singles.filter((n) => draft[keyOf(x)].nos.includes(n)) })),
    })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(`Sheet numbers saved (${r.data.saved})`)
    onSaved()
  }
  const focusNext = (i) => {
    const el = document.querySelector(`[data-hall="${hall.roomId ?? 'none'}"][data-sheet-index="${i + 1}"]`)
    if (el) { el.focus(); el.select?.() }
  }
  const print = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '194mm' }}>
      <ReportTitle titleUrl={branding.titleUrl} maxHeight="22mm" className="mb-1" />
      <h1 className="text-center text-lg font-bold uppercase">{hall.name} · answer sheets</h1>
      <p className="mb-2 text-center text-xs">{exam.name} · {longDate(date)} · Supervisor(s): {hall.supervisors.join(', ') || '____________________'}</p>
      <table className="w-full border-collapse text-[11px]">
        <thead><tr>{['Seat', 'Roll No', 'Student', 'Class', 'Paper', 'Sheet no.', 'Continuation nos. (S = single)', 'Signature'].map((x) => <th key={x} className="border border-black px-1 py-1 text-left">{x}</th>)}</tr></thead>
        <tbody>
          {hall.rows.map((r) => (
            <tr key={keyOf(r)}>
              <td className="border border-black px-1 py-0.5 whitespace-nowrap">{seatText(r.seat, hall.seatsPerDesk)}</td>
              <td className="border border-black px-1 py-0.5 font-mono">{r.rollNo}</td>
              <td className="border border-black px-1 py-0.5">{r.student.fullName}</td>
              <td className="border border-black px-1 py-0.5"><RichText text={classLabelText(r.className, r.sectionName)} ordinal /></td>
              <td className="border border-black px-1 py-0.5">{r.subject}</td>
              <td className="border border-black px-1 py-0.5 font-mono">{r.attendance === 'absent' ? 'Absent' : r.attendance === 'exempt' ? 'Exempt' : draft[keyOf(r)].sheet}</td>
              <td className="border border-black px-1 py-0.5 font-mono">{draft[keyOf(r)].nos.map((n) => sheetNoText(n, draft[keyOf(r)].singles)).join(', ')}</td>
              <td className="min-w-20 border border-black px-1 py-0.5" />
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-10 flex justify-between text-xs"><span>Supervisor: ____________________</span><span>Superintendent: ____________________</span></div>
    </div>,
  )
  // the n-th writable box (Enter jumps to the next one)
  const order = new Map(writable.map((r, i) => [keyOf(r), i]))
  const problems = writable.filter(serialProblem).length
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card">
      {[...new Set(writable.filter((r) => r.answerOnPaper).map((r) => r.paperId))].map((id) => (
        <datalist key={id} id={`serials-${hall.roomId ?? 'none'}-${id}`}>{freeOf(id).map((no) => <option key={no} value={no} />)}</datalist>
      ))}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-4 py-2">
        <p className="flex items-center gap-1.5 font-semibold"><DoorOpen className="size-4" />{hall.name}</p>
        <p className="text-xs text-muted-foreground">{hall.students} student(s){hall.absent ? ` · ${hall.absent} absent` : ''}{hall.roomId ? ` · Supervisor: ${hall.supervisors.join(', ') || 'not given'}` : ''}</p>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {writable.length > 0 && (
            <>
              <Input className="h-8 w-28 font-mono text-xs" placeholder="First sheet no." value={from} onChange={(e) => setFrom(e.target.value)} aria-label="First sheet number" />
              <Button type="button" size="sm" variant="outline" disabled={!from.trim()} onClick={fill} title="Numbers the empty boxes in seat order"><Wand2 className="mr-1 size-3.5" />Number in order</Button>
            </>
          )}
          <Button type="button" size="sm" variant="ghost" onClick={print}><Printer className="mr-1 size-3.5" />Print</Button>
          {hall.canWrite && <Button type="button" size="sm" disabled={busy || !changed.length || problems > 0} onClick={save}><Save className="mr-1 size-3.5" />{busy ? 'Saving…' : `Save${changed.length ? ` (${changed.length})` : ''}`}</Button>}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              {['Seat', 'Roll', 'Student', 'Class', 'Paper', 'Attendance', onPaperRows ? 'Sheet / paper no.' : 'Answer sheet no.', 'Continuation sheet nos. (D 4 pages · S 2)'].map((x) => <th key={x} className="px-3 py-2 font-medium">{x}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {hall.rows.map((r) => {
              const d = draft[keyOf(r)]
              const off = r.attendance === 'absent' || r.attendance === 'exempt'
              const my = order.get(keyOf(r)) ?? -1
              return (
                <tr key={keyOf(r)} className={cn('align-top', r.attendance === 'absent' && 'bg-red-50/60 dark:bg-red-950/20')}>
                  <td className="whitespace-nowrap px-3 py-1.5 text-xs">{seatText(r.seat, hall.seatsPerDesk)}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{r.rollNo ?? ''}</td>
                  <td className="px-3 py-1.5"><p className="font-medium">{r.student.fullName}</p><p className="text-xs text-muted-foreground">{r.student.fatherName}</p></td>
                  <td className="px-3 py-1.5 text-xs"><RichText text={classLabelText(r.className, r.sectionName)} ordinal /></td>
                  <td className="px-3 py-1.5 text-xs">{r.subject}</td>
                  <td className="px-3 py-1.5 text-xs">
                    {r.attendance === 'absent' ? <span className="font-medium text-red-600">Absent</span> : r.attendance === 'exempt' ? <span className="text-muted-foreground">Exempt</span> : r.register || r.attendance === 'present' ? 'Present' : <span className="text-muted-foreground">Register not taken</span>}
                    {r.register && r.register.status !== 'present' && <span className="block text-[11px] text-muted-foreground">Register: {r.register.label}{r.register.remarks ? ` (${r.register.remarks})` : ''}</span>}
                  </td>
                  <td className="px-3 py-1.5">
                    {r.canWrite ? (
                      <Input data-hall={hall.roomId ?? 'none'} data-sheet-index={my} className={cn('h-8 w-28 font-mono text-xs', serialProblem(r) && 'border-destructive')} maxLength={30} value={d.sheet}
                        {...(r.answerOnPaper ? { list: `serials-${hall.roomId ?? 'none'}-${r.paperId}`, placeholder: 'Paper no.', onBlur: () => { const no = normalSerial(d.sheet); if (no && no !== d.sheet) set(keyOf(r), { sheet: no }) } } : {})}
                        onChange={(e) => set(keyOf(r), { sheet: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); focusNext(my) } }} />
                    ) : (
                      <span className="font-mono text-xs">{off ? <span className="font-sans text-muted-foreground">No answer sheet</span> : (d.sheet || '—')}</span>
                    )}
                    {r.canWrite && serialProblem(r) && <p className="mt-0.5 text-[11px] text-destructive">{serialProblem(r)}</p>}
                    {r.canWrite && r.answerOnPaper && !serialProblem(r) && <p className="mt-0.5 text-[11px] text-muted-foreground">{(copies?.[r.paperId] ?? []).length ? 'Number on the question paper' : 'No paper with a number is printed yet'}</p>}
                    {r.lock && !off && <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground"><Lock className="size-3" />{r.lock}</p>}
                  </td>
                  <td className="px-3 py-1.5">
                    {off ? <span className="text-xs text-muted-foreground">—</span>
                      : <SheetNos value={d.nos} singles={d.singles} disabled={!r.canWrite} onChange={(v) => set(keyOf(r), { nos: v })} onSinglesChange={(v) => set(keyOf(r), { singles: v })} />}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
