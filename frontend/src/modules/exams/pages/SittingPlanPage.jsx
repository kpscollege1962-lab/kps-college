import { useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, Armchair, CalendarDays, Copy, DoorOpen, Pencil, Plus, Printer, ShieldCheck, Shuffle, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import {
  addExamRoomService, clearSittingPlanService, copySittingPlanService, makeSittingPlanService, moveSeatService, removeExamRoomService, saveExamDutiesService, sittingPlanService, updateExamRoomService,
} from '../services/examExtras.service'
import { Empty, FieldLabel, Stat } from '../components/Bits'
import { OralTag } from '../components/PaperMode'
import { dateRange, longDate, shortDate } from '../utils/examFormat'
import ReportTitle from '@/components/print/ReportTitle'
import { usePrintSigns } from '@/modules/signatures/hooks/usePrintSigns'

const SEAT = ['A', 'B', 'C']
// a soft colour per class (screen and print), so mixing is visible at a glance
const TINTS = ['#dbeafe', '#fde68a', '#bbf7d0', '#fbcfe8', '#ddd6fe', '#fed7aa', '#a5f3fc', '#e5e7eb', '#fecaca', '#d9f99d']

// Examination → Sitting plan (step 38): the campus's exam rooms (rows x desks, 1-3 students a
// desk) and, after the roll numbers are given, every candidate's room / desk / seat. "Mix classes"
// puts students of different classes next to each other. Prints a chart per room for the door
// and a seat list; the seat shows on the admit card.
// Step 42: two students of the same class never share a desk; one seat per student for the whole
// exam, and a paper DAY (`?day=`) shows only the classes with a written paper that day (oral
// papers need no seat); the superintendent, deputy and hall supervisors (duty sheet print).
// Step 45: a paper day may have its OWN plan (shuffled day by day, or the same seats on some days);
// a day without one uses the whole-exam plan. The day chips load each day's plan (`?day=`).
export default function SittingPlanPage() {
  const { campusId, exam, canManage, printer, branding } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const askedDay = params.get('day') || null
  const q = useFeeQuery(exam ? `${campusId}|sitting|${exam.id}|${askedDay ?? ''}` : null, () => sittingPlanService(campusId, exam.id, askedDay))
  const [roomEdit, setRoomEdit] = useState(null) // {} new | room
  const [making, setMaking] = useState(false)
  const [moving, setMoving] = useState(null) // seat
  const [busy, setBusy] = useState(false)
  const [copying, setCopying] = useState(false)
  const data = q.data
  // a colour per class, the same on every day
  const classTint = useMemo(() => new Map((data?.classes ?? []).map((c, i) => [c.classGroupId, TINTS[i % TINTS.length]])), [data])
  if (!exam) return null
  const open = canManage && exam.status !== 'published'
  const writtenDays = (data?.days ?? []).filter((d) => d.written.length)
  const day = writtenDays.find((d) => d.date === data?.day) ?? null
  const setDay = (v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set('day', v); else n.delete('day'); return n }, { replace: true })
  // the server sends the plan of the day shown (its own, else the whole-exam plan: its writers only)
  const plan = data?.plan ?? []
  const dayPlans = new Set(data?.dayPlans ?? [])
  const ownDay = Boolean(day && data?.planDay === day.date)
  const anyPlan = Boolean(data && (data.hasWholePlan || dayPlans.size))
  // the plan shown, to copy to other days: this day's own plan, else the whole-exam plan
  const copyFrom = ownDay ? day.date : data?.hasWholePlan && plan.length ? 'all' : null

  // a day: removes its own plan (it uses the whole-exam plan again); whole exam: every plan
  const clear = async (oneDay) => {
    if (!oneDay && !window.confirm(dayPlans.size ? `Clear the whole-exam plan and the ${dayPlans.size} day plan(s)?` : 'Clear the sitting plan?')) return
    setBusy(true)
    const r = await clearSittingPlanService(campusId, exam.id, oneDay)
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(oneDay ? 'This day uses the whole-exam plan again' : 'Sitting plan cleared')
    q.reload()
  }

  const dayTitle = day ? ` · ${longDate(day.date)}` : ''
  const printCharts = () => printer.print(
    <>
      {plan.map((room) => (
        <div key={room.id} className="fee-page report-print bg-white text-black" style={{ width: '281mm' }}>
          <ReportTitle titleUrl={branding.titleUrl} maxHeight="22mm" className="mb-1" />
          <h1 className="text-center text-lg font-bold uppercase">Sitting plan · {room.name}</h1>
          <p className="text-center text-xs">{exam.name}{dayTitle} · {room.seats.length} students · <DoorList room={room} /></p>
          {day && <p className="text-center text-[11px]"><DayPapers day={day} /></p>}
          <p className="mb-1 mt-1 text-center text-[10px] uppercase tracking-wider">Front of the room (board)</p>
          <RoomGrid room={room} tint={classTint} printing />
          <SupervisorLine duties={data.duties} room={room} day={day} />
        </div>
      ))}
    </>,
    'landscape',
  )
  const printList = () => printer.print(
    <div className="fee-page report-print bg-white text-black" style={{ width: '194mm' }}>
      <ReportTitle titleUrl={branding.titleUrl} maxHeight="22mm" className="mb-1" />
      <h1 className="mb-2 text-center text-lg font-bold uppercase">Seat list · {exam.name}{dayTitle}</h1>
      <table className="w-full border-collapse text-xs">
        <thead><tr>{['Roll No', 'Student', 'Class', 'Room', 'Seat'].map((h) => <th key={h} className="border border-black px-1.5 py-1 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {plan.flatMap((r) => r.seats.map((s) => ({ ...s, roomName: r.name, spd: r.seatsPerDesk })))
            .sort((a, b) => String(a.rollNo).localeCompare(String(b.rollNo), undefined, { numeric: true }))
            .map((s) => (
              <tr key={s.enrollmentId}>
                <td className="border border-black px-1.5 py-0.5 font-mono">{s.rollNo}</td>
                <td className="border border-black px-1.5 py-0.5">{s.student.fullName}</td>
                <td className="border border-black px-1.5 py-0.5"><RichText text={classLabelText(s.className, s.sectionName)} ordinal /></td>
                <td className="border border-black px-1.5 py-0.5">{s.roomName}</td>
                <td className="border border-black px-1.5 py-0.5">Row {s.row}, Desk {s.col}{s.spd > 1 ? ` (${SEAT[s.seat - 1]})` : ''}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>,
  )

  return (
    <div className="space-y-4">
      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Sit the exam" value={data.totals.candidates} />
            <Stat label="With a roll number" value={data.totals.withRollNo} tone={data.totals.withoutRollNo ? 'warn' : null} />
            <Stat label="Seated" value={data.totals.seated} tone={data.totals.seated && !data.totals.notSeated ? 'good' : null} />
            <Stat label="Not seated" value={data.totals.notSeated} tone={data.totals.notSeated ? 'warn' : null} />
          </div>
          {!data.totals.withRollNo && <Alert><AlertDescription>Give roll numbers first (Roll numbers & admit cards): the sitting plan seats students by roll number.</AlertDescription></Alert>}
          {data.totals.withoutRollNo > 0 && data.totals.withRollNo > 0 && <Alert><AlertDescription>{data.totals.withoutRollNo} student(s) have no roll number yet and cannot be seated.</AlertDescription></Alert>}

          <section className="rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
              <p className="flex items-center gap-1.5 font-semibold"><DoorOpen className="size-4" />Exam rooms</p>
              <span className="text-xs text-muted-foreground">{data.rooms.filter((r) => r.isActive).reduce((a, r) => a + r.capacity, 0)} seats in the active rooms</span>
              {canManage && <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => setRoomEdit({})}><Plus className="mr-1 size-3.5" />Add room</Button>}
            </div>
            {!data.rooms.length ? <p className="px-4 py-6 text-center text-sm text-muted-foreground">No exam rooms yet. Add the rooms (e.g. Hall A: 6 rows, 5 desks, 2 students a desk).</p> : (
              <div className="flex flex-wrap gap-2 p-3">
                {data.rooms.map((r) => (
                  <div key={r.id} className={cn('flex items-center gap-2 rounded-xl border border-border px-3 py-1.5 text-sm', !r.isActive && 'opacity-50')}>
                    <span className="font-medium">{r.name}</span>
                    <span className="text-xs text-muted-foreground">{r.rows} × {r.cols}{r.seatsPerDesk > 1 ? ` × ${r.seatsPerDesk}` : ''} = {r.capacity}{!r.isActive ? ' · off' : ''}</span>
                    {canManage && <Button type="button" size="icon-xs" variant="ghost" title="Edit" onClick={() => setRoomEdit(r)}><Pencil className="size-3" /></Button>}
                  </div>
                ))}
              </div>
            )}
          </section>

          {writtenDays.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <CalendarDays className="size-4 text-muted-foreground" />
                <span className="mr-1 text-xs font-medium text-muted-foreground">Paper day:</span>
                {[{ date: null }, ...writtenDays].map((d) => (
                  <button key={d.date ?? 'all'} type="button" onClick={() => setDay(d.date)}
                    title={d.date ? (dayPlans.has(d.date) ? 'This day has its own plan' : 'Uses the whole-exam plan') : 'The whole-exam plan'}
                    className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs', (day?.date ?? null) === d.date ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted')}>
                    {d.date ? shortDate(d.date) : 'Whole exam'}
                    {d.date && dayPlans.has(d.date) && <Shuffle className="size-3" aria-label="own plan" />}
                  </button>
                ))}
              </div>
              {day && (
                <p className="text-xs text-muted-foreground">
                  <span className={cn('mr-1 rounded px-1.5 py-0.5 font-medium', ownDay ? 'bg-primary/10 text-primary' : 'bg-muted')}>{ownDay ? 'Own plan for this day' : data.hasWholePlan ? 'Whole-exam plan' : 'No plan for this day yet'}</span>
                  <DayPapers day={day} />
                </p>
              )}
              {dayPlans.size > 0 && !day && <p className="text-xs text-muted-foreground"><Shuffle className="mr-1 inline size-3" />{dayPlans.size} day(s) have their own plan; the other days use this whole-exam plan.</p>}
            </div>
          )}

          {!anyPlan ? <Empty>No sitting plan yet.</Empty> : !plan.length ? <Empty>{day ? (ownDay || data.hasWholePlan ? 'No seated student has a written paper on this day.' : 'No plan for this day yet: make one for this day, or a whole-exam plan.') : 'No whole-exam plan: the days have their own plans (pick a day above).'}</Empty> : plan.map((room) => (
            <section key={room.id} className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border px-4 py-2">
                <p className="font-semibold">{room.name}</p>
                <p className="text-xs text-muted-foreground">{room.seats.length} of {room.capacity} seats{day ? ' today' : ''} · <DoorList room={room} /></p>
                <p className="ml-auto text-xs"><SupervisorLine duties={data.duties} room={room} day={day} inline /></p>
              </div>
              <div className="overflow-x-auto p-3">
                <p className="mb-1 text-center text-[10px] uppercase tracking-wider text-muted-foreground">Front of the room (board)</p>
                <RoomGrid room={room} tint={classTint} onPick={open ? (seat) => setMoving({ ...seat, roomId: room.id }) : null} />
              </div>
            </section>
          ))}
          {open && plan.length > 0 && <p className="text-xs text-muted-foreground">Click a student to move them to another seat (a student already there swaps places). Two students of the same class never share a desk.{day && !ownDay ? ' This day uses the whole-exam plan: a move changes it for every day without its own plan.' : ''}</p>}

          {(anyPlan || data.rooms.some((r) => r.isActive)) && (
            <DutiesPanel key={JSON.stringify(data.duties)} campusId={campusId} exam={exam} data={data} days={writtenDays} editable={open}
              printer={printer} branding={branding} onSaved={q.reload} />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {open && <Button type="button" size="sm" disabled={!data.totals.withRollNo || !data.rooms.some((r) => r.isActive)} onClick={() => setMaking(true)}><Shuffle className="mr-1 size-3.5" />{day ? `Make the plan for ${shortDate(day.date)}` : anyPlan ? 'Make / shuffle the plan' : 'Make the sitting plan'}</Button>}
            {open && copyFrom && writtenDays.some((d) => d.date !== copyFrom) && (
              <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setCopying(true)}
                title="Use the same seats on other paper days (each day keeps only the students who write that day)">
                <Copy className="mr-1 size-3.5" />Copy this plan to other days
              </Button>
            )}
            {open && ownDay && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => clear(day.date)}><Trash2 className="mr-1 size-3.5" />Remove this day's plan</Button>}
            {open && !day && anyPlan && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => clear(null)}><Trash2 className="mr-1 size-3.5" />Clear{dayPlans.size ? ' all plans' : ''}</Button>}
            <div className="ml-auto flex gap-2">
              <Button type="button" size="sm" variant="outline" disabled={!plan.length} onClick={printCharts}><Printer className="mr-1 size-3.5" />Room charts{day ? ' (this day)' : ''}</Button>
              <Button type="button" size="sm" variant="outline" disabled={!plan.length} onClick={printList}><Printer className="mr-1 size-3.5" />Seat list{day ? ' (this day)' : ''}</Button>
            </div>
          </div>

        </>
      )}
      {roomEdit && <RoomDialog campusId={campusId} room={roomEdit} onClose={() => setRoomEdit(null)} onDone={() => { setRoomEdit(null); q.reload() }} />}
      {making && data && <MakeDialog campusId={campusId} exam={exam} rooms={data.rooms.filter((r) => r.isActive)} classes={data.classes}
        days={writtenDays} dayPlans={dayPlans} startDay={day?.date ?? null}
        onClose={() => setMaking(false)} onDone={() => { setMaking(false); q.reload() }} />}
      {copying && data && copyFrom && <CopyPlanDialog campusId={campusId} exam={exam} from={copyFrom} days={writtenDays} dayPlans={dayPlans}
        onClose={() => setCopying(false)} onDone={() => { setCopying(false); q.reload() }} />}
      {moving && data && <MoveDialog campusId={campusId} exam={exam} seat={moving} rooms={data.rooms} planDay={data.planDay} onClose={() => setMoving(null)} onDone={() => { setMoving(null); q.reload() }} />}
    </div>
  )
}

// "Written: 3rd Mathematics, 5th English · Oral (no seat): 6th Viva"
function DayPapers({ day }) {
  const list = (papers) => papers.map((p, i) => <span key={p.paperId}>{i ? ', ' : ''}<RichText text={classNameText(p.className)} ordinal /> {p.subject}</span>)
  return (
    <>
      <b>Written:</b> {list(day.written)}
      {day.oral.length > 0 && <> · <b>Oral (no seat):</b> {list(day.oral)}</>}
    </>
  )
}

// Copy the plan shown (a day's own plan, or the whole-exam plan) to other paper days: each chosen
// day gets the same seats as its own plan (replacing one it had), keeping only the students who
// write a paper that day; students of that day who had no seat are counted, to seat by hand.
function CopyPlanDialog({ campusId, exam, from, days, dayPlans, onClose, onDone }) {
  const others = days.filter((d) => d.date !== from)
  const [picked, setPicked] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const flip = (date) => setPicked((s) => { const n = new Set(s); if (n.has(date)) n.delete(date); else n.add(date); return n })
  const replacing = others.filter((d) => picked.has(d.date) && dayPlans.has(d.date))
  const save = async () => {
    setBusy(true)
    const r = await copySittingPlanService(campusId, exam.id, { from, to: [...picked] })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    const short = r.data.days.filter((x) => x.notSeated > 0)
    toast.success(`Plan copied to ${r.data.days.length} day(s)`, {
      description: short.length ? short.map((x) => `${shortDate(x.date)}: ${x.notSeated} student(s) writing that day have no seat: seat them by hand`).join(' · ') : undefined,
      duration: short.length ? 10000 : 4000,
    })
    onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Copy the plan to other days</DialogTitle>
          <DialogDescription>
            The seats of {from === 'all' ? 'the whole-exam plan' : shortDate(from)} become each chosen day&apos;s own plan. A day keeps only the students who write a paper that day; you can still move seats on each day.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <FieldLabel>Copy to</FieldLabel>
            <button type="button" className="ml-auto text-xs text-primary hover:underline" onClick={() => setPicked(new Set(others.map((d) => d.date)))}>All other days</button>
            <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setPicked(new Set())}>None</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {others.map((d) => (
              <button key={d.date} type="button" onClick={() => flip(d.date)}
                className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs', picked.has(d.date) ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted')}>
                {shortDate(d.date)}{dayPlans.has(d.date) && <Shuffle className="size-3" aria-label="has its own plan" />}
              </button>
            ))}
          </div>
          {replacing.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {replacing.map((d) => shortDate(d.date)).join(', ')} already {replacing.length === 1 ? 'has' : 'have'} its own plan: it is replaced.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !picked.size} onClick={save}>{busy ? 'Copying…' : `Copy to ${picked.size || ''} day${picked.size === 1 ? '' : 's'}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// the hall's supervisors of the day (or "choose a day" on the whole-exam view)
function SupervisorLine({ duties, room, day, inline = false }) {
  if (!day) return null
  const names = (duties?.supervisors ?? []).find((s) => s.date === day.date && s.roomId === room.id)?.staff.map((x) => x.name) ?? []
  if (inline) return <span className={names.length ? '' : 'text-amber-700 dark:text-amber-400'}>Supervisor: {names.length ? names.join(', ') : 'not given'}</span>
  return (
    <div className="mt-4 flex justify-between text-xs">
      <span>Supervisor(s): {names.join(', ') || '____________________'}</span>
      <span>Signature: ____________________</span>
    </div>
  )
}

// "3rd: 301–315 · 5th: 501–510": the roll numbers of each class in the room (for the door)
function DoorList({ room }) {
  const by = new Map()
  for (const s of room.seats) {
    if (!by.has(s.classGroupId)) by.set(s.classGroupId, { name: s.className, rolls: [] })
    by.get(s.classGroupId).rolls.push(s.rollNo)
  }
  const sorted = (a) => [...a].sort((x, y) => String(x).localeCompare(String(y), undefined, { numeric: true }))
  return [...by.values()].map((c, i) => {
    const r = sorted(c.rolls)
    return <span key={i}>{i ? ' · ' : ''}<RichText text={classNameText(c.name)} ordinal />: {r[0]}{r.length > 1 ? `–${r[r.length - 1]}` : ''} ({r.length})</span>
  })
}

function RoomGrid({ room, tint, printing = false, onPick }) {
  const at = new Map(room.seats.map((s) => [`${s.row}-${s.col}-${s.seat}`, s]))
  return (
    <div className="mx-auto grid w-fit gap-1.5" style={{ gridTemplateColumns: `repeat(${room.cols}, minmax(0, auto))` }}>
      {Array.from({ length: room.rows }, (_, r) => Array.from({ length: room.cols }, (__, c) => (
        <div key={`${r}-${c}`} className={cn('flex gap-0.5 rounded-md border p-0.5', printing ? 'border-black' : 'border-border')}>
          {Array.from({ length: room.seatsPerDesk }, (___, k) => {
            const s = at.get(`${r + 1}-${c + 1}-${k + 1}`)
            const Tag = onPick && s ? 'button' : 'div'
            return (
              <Tag key={k} type={Tag === 'button' ? 'button' : undefined} onClick={onPick && s ? () => onPick(s) : undefined}
                title={s ? `${s.student.fullName} · Row ${r + 1}, Desk ${c + 1}` : `Row ${r + 1}, Desk ${c + 1}: empty`}
                className={cn('flex w-[4.6rem] flex-col items-center justify-center rounded px-0.5 py-1 text-center leading-tight',
                  printing ? 'text-[9px]' : 'text-[11px]', !s && 'text-muted-foreground', onPick && s && 'hover:ring-2 hover:ring-primary')}
                style={s ? { backgroundColor: tint.get(s.classGroupId), color: '#111' } : undefined}>
                {s ? <>
                  <span className="font-mono font-semibold">{s.rollNo}</span>
                  <span className="max-w-full truncate"><RichText text={classLabelText(s.className, s.sectionName)} ordinal /></span>
                </> : <Armchair className="size-3 opacity-40" />}
              </Tag>
            )
          })}
        </div>
      )))}
    </div>
  )
}

function RoomDialog({ campusId, room, onClose, onDone }) {
  const editing = Boolean(room.id)
  const [f, setF] = useState({ name: room.name ?? '', rows: room.rows ?? 6, cols: room.cols ?? 5, seatsPerDesk: room.seatsPerDesk ?? 1, note: room.note ?? '', isActive: room.isActive ?? true })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const save = async () => {
    setBusy(true)
    const body = { ...f, rows: Number(f.rows), cols: Number(f.cols), seatsPerDesk: Number(f.seatsPerDesk) }
    const r = editing ? await updateExamRoomService(campusId, room.id, body) : await addExamRoomService(campusId, body)
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(editing ? 'Room saved' : 'Room added')
    onDone()
  }
  const remove = async () => {
    setBusy(true)
    const r = await removeExamRoomService(campusId, room.id)
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(r.data.switchedOff ? 'The room is used in a sitting plan: switched off instead' : 'Room removed')
    onDone()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? `Edit ${room.name}` : 'Add an exam room'}</DialogTitle>
          <DialogDescription>Desks in rows (front to back) and desks per row; 1 to 3 students a desk.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1"><FieldLabel>Name</FieldLabel><Input value={f.name} onChange={set('name')} placeholder="e.g. Hall A, Room 12" maxLength={60} /></div>
          <div className="space-y-1"><FieldLabel>Rows (front to back)</FieldLabel><Input type="number" min="1" max="50" value={f.rows} onChange={set('rows')} /></div>
          <div className="space-y-1"><FieldLabel>Desks per row</FieldLabel><Input type="number" min="1" max="50" value={f.cols} onChange={set('cols')} /></div>
          <div className="space-y-1">
            <FieldLabel>Students per desk</FieldLabel>
            <Select value={String(f.seatsPerDesk)} onValueChange={(v) => setF((x) => ({ ...x, seatsPerDesk: Number(v) }))}>
              <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{[1, 2, 3].map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><FieldLabel>Seats</FieldLabel><p className="py-2 text-sm font-semibold">{(Number(f.rows) || 0) * (Number(f.cols) || 0) * (Number(f.seatsPerDesk) || 1)}</p></div>
          <div className="col-span-2 space-y-1"><FieldLabel>Note (optional)</FieldLabel><Input value={f.note} onChange={set('note')} maxLength={255} placeholder="e.g. Ground floor, near the office" /></div>
          {editing && <label className="col-span-2 flex items-center gap-2 text-sm"><Checkbox checked={f.isActive} onCheckedChange={(v) => setF((x) => ({ ...x, isActive: Boolean(v) }))} />In use (switched off rooms are not offered for new plans)</label>}
        </div>
        <DialogFooter className="sm:justify-between">
          {editing ? <Button type="button" variant="ghost" disabled={busy} onClick={remove}><Trash2 className="mr-1 size-3.5" />Remove</Button> : <span />}
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
            <Button type="button" disabled={busy || !f.name.trim()} onClick={save}>Save</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MakeDialog({ campusId, exam, rooms, classes, days, dayPlans, startDay, onClose, onDone }) {
  const [order, setOrder] = useState(rooms.map((r) => r.id))
  const [on, setOn] = useState(new Set(rooms.map((r) => r.id)))
  // classes whose papers are all oral need no seat: unticked to begin with
  const anyWritten = classes.some((c) => c.written > 0)
  const [cls, setCls] = useState(() => new Set(classes.filter((c) => c.withRollNo && (!anyWritten || c.written > 0)).map((c) => c.classGroupId)))
  const [mode, setMode] = useState('mix')
  // step 45: the whole exam, or chosen paper days (each gets its own plan)
  const [scope, setScope] = useState(startDay ? 'days' : 'all')
  const [picked, setPicked] = useState(() => new Set(startDay ? [startDay] : days.map((d) => d.date)))
  const [shuffle, setShuffle] = useState(true)
  const [busy, setBusy] = useState(false)
  const chosen = order.filter((id) => on.has(id))
  const rollsOf = new Map(classes.map((c) => [c.classGroupId, c.withRollNo]))
  const pickedDays = days.filter((d) => picked.has(d.date))
  // the groups seated together: the whole exam, each day (shuffle / one day), or every chosen day at once
  const groups = scope === 'all' ? [[...cls]]
    : shuffle || pickedDays.length === 1 ? pickedDays.map((d) => [...new Set(d.written.map((p) => p.classGroupId))].filter((id) => cls.has(id)))
      : [[...new Set(pickedDays.flatMap((d) => d.written.map((p) => p.classGroupId)))].filter((id) => cls.has(id))]
  // one student of each class on a desk; the fullest group decides
  const fit = groups.map((g) => ({
    needed: g.reduce((a, id) => a + (rollsOf.get(id) ?? 0), 0),
    seats: chosen.reduce((a, id) => {
      const r = rooms.find((x) => x.id === id)
      return a + (r ? r.rows * r.cols * Math.min(r.seatsPerDesk, Math.max(1, g.length)) : 0)
    }, 0),
  }))
  const worst = fit.reduce((w, f) => (!w || f.needed - f.seats > w.needed - w.seats ? f : w), null) ?? { needed: 0, seats: 0 }
  const moveUp = (i, d) => setOrder((o) => { const n = [...o]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n })
  const toggle = (set, id, v) => set((s) => { const n = new Set(s); if (v) n.add(id); else n.delete(id); return n })
  const save = async () => {
    setBusy(true)
    const body = { roomIds: chosen, classGroupIds: [...cls], mode, shuffle: scope === 'all' ? false : shuffle, days: scope === 'days' ? pickedDays.map((d) => d.date) : [] }
    const r = await makeSittingPlanService(campusId, exam.id, body)
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success(scope === 'all'
      ? `${r.data.seated} students seated in ${r.data.rooms} room(s) for the whole exam`
      : `Plan made for ${r.data.days.length} day(s)${shuffle && r.data.days.length > 1 ? ', new seats every day' : ''}`)
    onDone()
  }
  const card = (active) => cn('rounded-xl border px-3 py-2 text-left text-sm', active ? 'border-primary bg-primary/5' : 'border-border')
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Make the sitting plan</DialogTitle>
          <DialogDescription>Rooms fill in the order below, desk by desk from the front; two students of the same class never share a desk. Making a plan again replaces that plan.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <FieldLabel>Plan for</FieldLabel>
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" className={card(scope === 'all')} onClick={() => setScope('all')}>
                <p className="font-medium">Whole exam</p><p className="text-xs text-muted-foreground">One seat per student, used on every day without its own plan</p>
              </button>
              <button type="button" className={card(scope === 'days')} disabled={!days.length} onClick={() => setScope('days')}>
                <p className="font-medium">Chosen days</p><p className="text-xs text-muted-foreground">These paper days get their own plan; only the classes writing that day sit</p>
              </button>
            </div>
          </div>
          {scope === 'days' && (
            <div className="space-y-2 rounded-xl border border-border p-2.5">
              <div className="flex items-center gap-2">
                <FieldLabel>Days</FieldLabel>
                <button type="button" className="ml-auto text-xs text-primary hover:underline" onClick={() => setPicked(new Set(days.map((d) => d.date)))}>All days</button>
                <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => setPicked(new Set())}>None</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {days.map((d) => (
                  <button key={d.date} type="button" onClick={() => toggle(setPicked, d.date, !picked.has(d.date))}
                    className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs', picked.has(d.date) ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted')}>
                    {shortDate(d.date)}{dayPlans.has(d.date) && <Shuffle className="size-3" aria-label="has its own plan" />}
                  </button>
                ))}
              </div>
              {pickedDays.some((d) => dayPlans.has(d.date)) && <p className="text-xs text-amber-700 dark:text-amber-400">Days marked <Shuffle className="inline size-3" /> already have their own plan: it is replaced.</p>}
              {pickedDays.length > 1 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <button type="button" className={card(shuffle)} onClick={() => setShuffle(true)}>
                    <p className="font-medium">Shuffle every day</p><p className="text-xs text-muted-foreground">A new seat for each student on each of these days</p>
                  </button>
                  <button type="button" className={card(!shuffle)} onClick={() => setShuffle(false)}>
                    <p className="font-medium">Same seats on these days</p><p className="text-xs text-muted-foreground">One arrangement for all of them (change it later for other days)</p>
                  </button>
                </div>
              )}
              {pickedDays.length === 1 && (
                <label className="flex items-center gap-2 text-sm"><Checkbox checked={shuffle} onCheckedChange={(v) => setShuffle(Boolean(v))} />Shuffle (students in a random order, not by roll number)</label>
              )}
            </div>
          )}
          <div className="space-y-1">
            <FieldLabel>Classes</FieldLabel>
            <div className="grid gap-1 sm:grid-cols-2">
              {classes.map((c) => (
                <label key={c.classGroupId} className={cn('flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm', !c.withRollNo && 'opacity-50')}>
                  <Checkbox checked={cls.has(c.classGroupId)} disabled={!c.withRollNo} onCheckedChange={(v) => toggle(setCls, c.classGroupId, v)} />
                  <span className="flex-1"><RichText text={classNameText(c.name)} ordinal /> <span className="text-xs text-muted-foreground">{c.withRollNo} student(s)</span></span>
                  {c.written === 0 && c.oral > 0 && <OralTag className="normal-case" />}
                </label>
              ))}
            </div>
            {classes.some((c) => c.written === 0 && c.oral > 0) && <p className="text-xs text-muted-foreground">Classes marked Oral have only oral papers: they need no seat (tick one if you still want it seated).</p>}
          </div>
          <div className="space-y-1">
            <FieldLabel>Rooms</FieldLabel>
            {order.map((id, i) => {
              const r = rooms.find((x) => x.id === id)
              return (
                <div key={id} className="flex items-center gap-2 rounded-lg border border-border px-2 py-1 text-sm">
                  <Checkbox checked={on.has(id)} onCheckedChange={(v) => toggle(setOn, id, v)} />
                  <span className="flex-1">{r.name} <span className="text-xs text-muted-foreground">{r.capacity} seats</span></span>
                  <Button type="button" size="icon-xs" variant="ghost" disabled={i === 0} onClick={() => moveUp(i, -1)}><ArrowUp className="size-3" /></Button>
                  <Button type="button" size="icon-xs" variant="ghost" disabled={i === order.length - 1} onClick={() => moveUp(i, 1)}><ArrowDown className="size-3" /></Button>
                </div>
              )
            })}
          </div>
          <p className={cn('text-sm', worst.seats < worst.needed ? 'text-red-600' : 'text-muted-foreground')}>
            {worst.seats} seats for {worst.needed} students{scope === 'days' && groups.length > 1 ? ' (the fullest day)' : ''}{worst.seats < worst.needed ? `: ${worst.needed - worst.seats} more seats needed` : ''}
          </p>
          <div className="grid gap-2">
            {[['mix', 'Mix the classes', 'Desk partners and the students in front / behind are of different classes (e.g. 8th beside 7th)'], ['class', 'Class by class', 'Each class together; its desk partner comes from another class']].map(([v, l, h]) => (
              <button key={v} type="button" onClick={() => setMode(v)} className={card(mode === v)}>
                <p className="font-medium">{l}</p><p className="text-xs text-muted-foreground">{h}</p>
              </button>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy || !chosen.length || !cls.size || (scope === 'days' && !pickedDays.length) || worst.seats < worst.needed} onClick={save}>
            {scope === 'days' && pickedDays.length > 1 && shuffle ? `Shuffle ${pickedDays.length} days` : 'Make the plan'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Superintendent, deputy superintendent and the supervisors of each hall per paper day; the
// supervisor on duty writes the answer sheet numbers of their hall (Exam hall page).
function DutiesPanel({ campusId, exam, data, days, editable, printer, branding, onSaved }) {
  // Digital exam office papers (Campus settings → Signatures): the Controller's saved signature
  const signs = usePrintSigns(campusId, 'exam_papers')
  // every active room (and any room of the plan shown): seats may change rooms day by day
  const halls = data.rooms.filter((r) => r.isActive || data.plan.some((p) => p.id === r.id)).map((r) => ({ id: r.id, name: r.name }))
  const start = () => ({
    sup: data.duties.superintendent?.id ?? null,
    dep: data.duties.deputy?.id ?? null,
    cells: Object.fromEntries(data.duties.supervisors.map((s) => [`${s.date}|${s.roomId}`, s.staff.map((x) => x.id)])),
  })
  const [f, setF] = useState(start)
  const [busy, setBusy] = useState(false)
  const nameOf = useMemo(() => {
    const m = new Map(data.staff.map((x) => [x.id, x.name]))
    for (const s of data.duties.supervisors) for (const x of s.staff) if (!m.has(x.id)) m.set(x.id, x.name)
    for (const x of [data.duties.superintendent, data.duties.deputy]) if (x && !m.has(x.id)) m.set(x.id, x.name)
    return m
  }, [data])
  const dirty = JSON.stringify(f) !== JSON.stringify(start())
  const cellOf = (date, roomId) => f.cells[`${date}|${roomId}`] ?? []
  const busyOn = (date) => new Set(halls.flatMap((h) => cellOf(date, h.id)))
  const setCell = (date, roomId, ids) => setF((x) => ({ ...x, cells: { ...x.cells, [`${date}|${roomId}`]: ids } }))
  const copyFirst = () => {
    const first = days[0]?.date
    if (!first) return
    setF((x) => {
      const cells = { ...x.cells }
      for (const d of days.slice(1)) for (const h of halls) cells[`${d.date}|${h.id}`] = [...(x.cells[`${first}|${h.id}`] ?? [])]
      return { ...x, cells }
    })
  }
  const save = async () => {
    setBusy(true)
    const supervisors = Object.entries(f.cells).filter(([, ids]) => ids.length).map(([k, staffIds]) => {
      const [date, roomId] = k.split('|')
      return { date, roomId: Number(roomId), staffIds }
    }).filter((s) => days.some((d) => d.date === s.date) && halls.some((h) => h.id === s.roomId))
    const r = await saveExamDutiesService(campusId, exam.id, { superintendentId: f.sup, deputyId: f.dep, supervisors })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success('Duties saved')
    onSaved()
  }
  const printSheet = () => printer.print(
    <DutySheet exam={exam} days={days} halls={halls} f={f} nameOf={nameOf} branding={branding} signs={signs} />,
    halls.length > 4 ? 'landscape' : 'portrait',
  )
  const none = '__none'
  const pick = (value, onChange, exclude = []) => (
    <Select value={value ? String(value) : none} disabled={!editable} onValueChange={(v) => onChange(v === none ? null : Number(v))}>
      <SelectTrigger className="h-9 w-full sm:w-64"><SelectValue>{(v) => (v === none ? 'Not chosen' : nameOf.get(Number(v)) ?? 'Not chosen')}</SelectValue></SelectTrigger>
      <SelectContent>
        <SelectItem value={none}>Not chosen</SelectItem>
        {data.staff.filter((x) => !exclude.includes(x.id)).map((x) => <SelectItem key={x.id} value={String(x.id)}>{x.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
  return (
    <section className="rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
        <p className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="size-4" />Examination duties</p>
        <span className="text-xs text-muted-foreground">The supervisor on duty writes the answer sheet and continuation sheet numbers of the students in their hall (Exam hall page).</span>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!days.length} onClick={printSheet}><Printer className="mr-1 size-3.5" />Duty sheet</Button>
      </div>
      <div className="space-y-4 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1"><FieldLabel>Superintendent</FieldLabel>{pick(f.sup, (v) => setF((x) => ({ ...x, sup: v })), [f.dep])}</div>
          <div className="space-y-1"><FieldLabel>Deputy superintendent</FieldLabel>{pick(f.dep, (v) => setF((x) => ({ ...x, dep: v })), [f.sup])}</div>
        </div>
        {!days.length ? <p className="text-sm text-muted-foreground">No written paper has a date yet (Date sheet).</p> : !halls.length ? <p className="text-sm text-muted-foreground">Add the exam rooms first.</p> : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="sticky left-0 bg-card px-2 py-2 font-medium">Paper day</th>
                  {halls.map((h) => <th key={h.id} className="min-w-44 px-2 py-2 font-medium">{h.name}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {days.map((d) => {
                  const taken = busyOn(d.date)
                  return (
                    <tr key={d.date} className="align-top">
                      <td className="sticky left-0 whitespace-nowrap bg-card px-2 py-2 font-medium">{shortDate(d.date)}<span className="block text-[11px] font-normal text-muted-foreground">{d.written.length} written paper(s)</span></td>
                      {halls.map((h) => {
                        const ids = cellOf(d.date, h.id)
                        return (
                          <td key={h.id} className="px-2 py-1.5">
                            <div className="flex flex-wrap gap-1">
                              {ids.map((id) => (
                                <span key={id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs">
                                  {nameOf.get(id) ?? 'Staff'}
                                  {editable && <button type="button" title="Remove" onClick={() => setCell(d.date, h.id, ids.filter((x) => x !== id))}><X className="size-3" /></button>}
                                </span>
                              ))}
                              {!ids.length && !editable && <span className="text-xs text-muted-foreground">—</span>}
                            </div>
                            {editable && ids.length < 4 && (
                              <Select value="" onValueChange={(v) => v && setCell(d.date, h.id, [...ids, Number(v)])}>
                                <SelectTrigger className="mt-1 h-7 w-full text-xs"><SelectValue>{() => (ids.length ? '+ Another supervisor' : '+ Supervisor')}</SelectValue></SelectTrigger>
                                <SelectContent>
                                  {data.staff.filter((x) => !taken.has(x.id)).map((x) => <SelectItem key={x.id} value={String(x.id)}>{x.name}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {editable && (
          <div className="flex flex-wrap items-center gap-2">
            {days.length > 1 && halls.length > 0 && <Button type="button" size="sm" variant="outline" onClick={copyFirst}><Copy className="mr-1 size-3.5" />Same supervisors as {shortDate(days[0].date)} on every day</Button>}
            <span className="text-xs text-muted-foreground">A teacher is in one hall a day.</span>
            <Button type="button" size="sm" className="ml-auto" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save duties'}</Button>
          </div>
        )}
      </div>
    </section>
  )
}

// The duty sheet, in the same look as the ready-made printouts (KPS indigo frame, title band):
// superintendent + deputy, then a row per paper day with the written papers and each hall's
// supervisors; issued on today's date (no signature lines).
const DUTY_INK = '#24275f'
const DUTY_SOFT = '#eceefa'
function DutySheet({ exam, days, halls, f, nameOf, branding, signs }) {
  const wide = halls.length > 4
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const first = days[0]?.date
  const last = days[days.length - 1]?.date
  const weekday = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { weekday: 'long' })
  const dayMonth = (iso) => new Date(`${iso}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const head = 'px-2 py-1.5 text-left text-[11px] font-bold uppercase tracking-wide text-white'
  const cell = 'px-2 py-1.5 align-middle'
  // papers of a day in class order (3rd, 4th … 10th; named classes after)
  const byClass = (a, b) => String(a.className ?? '').localeCompare(String(b.className ?? ''), undefined, { numeric: true })
  const line = { borderBottom: `0.6px solid ${DUTY_INK}40` }
  const person = (label, id) => (
    <div className="flex-1 rounded-[2mm] px-3 py-2" style={{ border: `0.8px solid ${DUTY_INK}`, background: DUTY_SOFT }}>
      <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: DUTY_INK }}>{label}</p>
      <p className="mt-0.5 text-[14px] font-semibold">{id ? <RichText text={nameOf.get(id) ?? ''} /> : <span className="text-gray-400">Not appointed</span>}</p>
    </div>
  )
  return (
    <div className="fee-page bg-white text-black" style={{ width: wide ? '281mm' : '194mm' }}>
      <div className="rounded-[3mm] p-[1.2mm]" style={{ border: `2.5px solid ${DUTY_INK}` }}>
        <div className="rounded-[2mm] px-[5mm] py-[4mm]" style={{ border: `0.6px solid ${DUTY_INK}` }}>
          <ReportTitle titleUrl={branding.titleUrl} maxHeight="22mm" className="mb-2" />
          <div className="flex justify-center">
            <p className="rounded-full px-6 py-1 text-center text-[13px] font-bold uppercase tracking-[0.14em] text-white" style={{ background: DUTY_INK }}>
              Examination duty sheet
            </p>
          </div>
          <p className="mt-1.5 text-center text-[13px] font-semibold" style={{ color: DUTY_INK }}>{exam.name}</p>
          {first && <p className="text-center text-[11px] text-gray-600">{dateRange(first, last)} · {days.length} paper day{days.length === 1 ? '' : 's'}</p>}

          <div className="mt-3 flex gap-3">
            {person('Superintendent', f.sup)}
            {person('Deputy superintendent', f.dep)}
          </div>

          <p className="mb-1 mt-4 text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: DUTY_INK }}>Hall supervisors</p>
          <table className="w-full border-collapse text-[11px]" style={{ border: `0.8px solid ${DUTY_INK}` }}>
            <thead>
              <tr style={{ background: DUTY_INK }}>
                <th className={head} style={{ width: '24mm' }}>Date</th>
                <th className={head}>Written papers</th>
                {halls.map((h) => <th key={h.id} className={head}>{h.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {days.map((d, i) => (
                <tr key={d.date} style={{ ...line, background: i % 2 ? DUTY_SOFT : '#ffffff' }}>
                  <td className={`${cell} whitespace-nowrap`}>
                    <span className="block font-bold" style={{ color: DUTY_INK }}>{weekday(d.date)}</span>
                    <span className="block text-[10px] text-gray-600">{dayMonth(d.date)}</span>
                  </td>
                  <td className={cell}>
                    <div className="flex flex-wrap gap-1">
                      {[...d.written].sort(byClass).map((p) => (
                        <span key={p.paperId} className="inline-flex overflow-hidden rounded-[1.2mm] text-[10px] leading-none" style={{ border: `0.6px solid ${DUTY_INK}55` }}>
                          <span className="px-1.5 py-[3px] font-bold text-white" style={{ background: DUTY_INK }}><RichText text={classNameText(p.className)} ordinal /></span>
                          <span className="bg-white px-1.5 py-[3px]">{p.subject}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  {halls.map((h) => {
                    const ids = f.cells[`${d.date}|${h.id}`] ?? []
                    return (
                      <td key={h.id} className={cell}>
                        {ids.length
                          ? ids.map((id) => <span key={id} className="block font-medium leading-snug"><RichText text={nameOf.get(id) ?? ''} /></span>)
                          : <span className="text-gray-400">—</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <p className="mt-2 text-[10.5px] text-gray-700">
            The supervisor of each hall writes the answer sheet and continuation sheet numbers of the students seated there.
          </p>
          <div className="mt-10 flex items-end justify-between gap-4 text-[10.5px]">
            <p className="whitespace-nowrap rounded-[1.5mm] px-2.5 py-1 font-semibold" style={{ border: `0.8px solid ${DUTY_INK}`, color: DUTY_INK }}>
              Issued on: {longDate(today)}
            </p>
            <div className="relative w-[60mm] text-center">
              {signs?.sign_exam_controller && <img src={signs.sign_exam_controller} alt="" className="absolute bottom-full left-1/2 h-[11mm] max-w-[44mm] -translate-x-1/2 object-contain" />}
              <div style={{ borderTop: `0.8px solid ${DUTY_INK}` }} />
              <p className="mt-1 font-bold uppercase tracking-[0.08em]" style={{ color: DUTY_INK }}>Controller of Examinations</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function MoveDialog({ campusId, exam, seat, rooms, planDay, onClose, onDone }) {
  const [roomId, setRoomId] = useState(String(seat.roomId))
  const room = rooms.find((r) => String(r.id) === roomId)
  const [row, setRow] = useState(seat.row)
  const [col, setCol] = useState(seat.col)
  const [s, setS] = useState(seat.seat)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    const r = await moveSeatService(campusId, exam.id, seat.enrollmentId, { roomId: Number(roomId), row: Number(row), col: Number(col), seat: Number(s), planDay: planDay ?? 'all' })
    setBusy(false)
    if (!r.success) return toast.error(r.message)
    toast.success('Seat changed')
    onDone()
  }
  const num = (n) => Array.from({ length: n }, (_, i) => i + 1)
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move {seat.rollNo}</DialogTitle>
          <DialogDescription><RichText text={seat.student.fullName} /> · now {seat.label}. A student already on the new seat swaps places.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1">
            <FieldLabel>Room</FieldLabel>
            <Select value={roomId} onValueChange={(v) => { setRoomId(v); setRow(1); setCol(1); setS(1) }}>
              <SelectTrigger className="h-9 w-full"><SelectValue>{(v) => rooms.find((r) => String(r.id) === v)?.name}</SelectValue></SelectTrigger>
              <SelectContent>{rooms.filter((r) => r.isActive || String(r.id) === roomId).map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {[['Row', row, setRow, room?.rows ?? 1], ['Desk', col, setCol, room?.cols ?? 1], ...(room?.seatsPerDesk > 1 ? [['Seat on the desk', s, setS, room.seatsPerDesk]] : [])].map(([label, v, set, n]) => (
            <div key={label} className="space-y-1">
              <FieldLabel>{label}</FieldLabel>
              <Select value={String(v)} onValueChange={(x) => set(Number(x))}>
                <SelectTrigger className="h-9 w-full"><SelectValue>{(x) => (label.startsWith('Seat') ? SEAT[Number(x) - 1] : x)}</SelectValue></SelectTrigger>
                <SelectContent>{num(n).map((i) => <SelectItem key={i} value={String(i)}>{label.startsWith('Seat') ? SEAT[i - 1] : i}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy} onClick={save}>Move</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
