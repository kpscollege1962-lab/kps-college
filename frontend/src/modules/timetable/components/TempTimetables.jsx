import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { format, parseISO, addDays } from 'date-fns'
import { CalendarRange, Plus, X, Eye, Send, Undo2, Trash2, Pencil, ArrowLeft, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { toLocalDateString } from '@/lib/dateUtils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  listTempsService, createTempService, updateTempService, issueTempService,
  withdrawTempService, deleteTempService,
} from '../services/timetable.service'

// Temporary timetables (step 59): a copy of the timetable for one date or a few dates (emergency,
// short day, function…). Edited on the same grid (?temp=<id>); issued = on those dates teachers
// and students get it, the normal timetable is not touched.

const dayText = (d) => format(parseISO(d), 'EEE d MMM yyyy')
const STATE = {
  draft: { label: 'Draft', cls: 'bg-muted text-muted-foreground' },
  today: { label: 'In force today', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  upcoming: { label: 'Issued', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  over: { label: 'Over', cls: 'bg-muted text-muted-foreground' },
}
export function TempState({ temp }) {
  const s = STATE[temp.state] ?? STATE.draft
  return <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', s.cls)}>{s.label}</span>
}

// Dates picker: a date box + Add, quick Today / Tomorrow, chips with ×.
function DatesField({ dates, onChange, allowPast = [] }) {
  const today = toLocalDateString()
  const [pick, setPick] = useState(today)
  const add = (d) => { if (d && !dates.includes(d)) onChange([...dates, d].sort()) }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Input type="date" min={today} value={pick} onChange={(e) => setPick(e.target.value)} className="h-8 w-44" />
        <Button type="button" variant="outline" size="sm" onClick={() => add(pick)} disabled={!pick || pick < today}><Plus className="size-3.5" /> Add</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => add(today)}>Today</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => add(toLocalDateString(addDays(new Date(), 1)))}>Tomorrow</Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {dates.map((d) => (
          <span key={d} className={cn('inline-flex items-center gap-1 rounded-full border py-0.5 pl-2.5 pr-1 text-xs', d < today && !allowPast.includes(d) && 'border-destructive')}>
            {dayText(d)}
            <button type="button" onClick={() => onChange(dates.filter((x) => x !== d))} className="rounded-full p-0.5 text-muted-foreground hover:bg-muted" aria-label="Remove date"><X className="size-3" /></button>
          </span>
        ))}
        {!dates.length && <span className="text-xs text-muted-foreground">No date yet.</span>}
      </div>
    </div>
  )
}

// New (temp = null) or edit (title, reason, dates).
export function TempFormDialog({ open, onOpenChange, campusId, sessionId, temp = null, temps = [], onSaved }) {
  const [title, setTitle] = useState('')
  const [reason, setReason] = useState('')
  const [dates, setDates] = useState([])
  const [copyFrom, setCopyFrom] = useState('0')
  const [saving, setSaving] = useState(false)
  const [openedFor, setOpenedFor] = useState(false)
  if (open !== openedFor) {
    setOpenedFor(open)
    if (open) {
      setTitle(temp?.title ?? '')
      setReason(temp?.reason ?? '')
      setDates(temp?.dates ?? [toLocalDateString()])
      setCopyFrom('0')
    }
  }

  const save = async () => {
    setSaving(true)
    const body = { title: title.trim(), reason: reason.trim() || null, dates }
    const result = temp
      ? await updateTempService(campusId, temp.id, body)
      : await createTempService(campusId, { ...body, sessionId, copyFrom: Number(copyFrom) || 0 })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    const saved = result.data.temp
    if (!temp) toast.success(`Made: a copy with ${result.data.copied?.periods ?? 0} periods and ${result.data.copied?.lessons ?? 0} lessons. Change what you need, then Issue.`)
    else toast.success('Saved')
    onOpenChange(false)
    onSaved?.(saved)
  }

  const copyName = (v) => (v === '0' ? 'The normal timetable' : temps.find((t) => String(t.id) === v)?.title ?? 'Timetable')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{temp ? 'Temporary timetable' : 'New temporary timetable'}</DialogTitle>
          <DialogDescription>
            {temp ? 'Name, reason and the dates it is for.' : 'Starts as a copy: change the times, lessons and teachers for those days. The normal timetable is not touched.'}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tmp-title">Name</Label>
            <Input id="tmp-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Short day, Sports day, Rain emergency" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tmp-reason">Reason (optional)</Label>
            <Textarea id="tmp-reason" rows={2} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>For the dates</Label>
            <DatesField dates={dates} onChange={setDates} allowPast={temp?.dates ?? []} />
          </div>
          {!temp && (
            <div className="flex flex-col gap-1.5">
              <Label>Start from</Label>
              <Select value={copyFrom} onValueChange={setCopyFrom}>
                <SelectTrigger className="h-8 w-72 text-sm"><SelectValue>{copyName}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">The normal timetable</SelectItem>
                  {temps.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.title} ({t.dates.map(dayText).join(', ')})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || !title.trim() || !dates.length}>
            {saving && <Loader2 className="size-3.5 animate-spin" />}{temp ? 'Save' : 'Make the copy'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// The list (toolbar button "Temporary timetable").
export function TempListDialog({ open, onOpenChange, campusId, sessionId }) {
  const navigate = useNavigate()
  const [temps, setTemps] = useState(null)
  const [newOpen, setNewOpen] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    listTempsService(campusId, sessionId).then((r) => {
      if (!alive) return
      if (r.success) setTemps(r.data.temps)
      else toast.error(r.message)
    })
    return () => { alive = false }
  }, [open, campusId, sessionId])

  const openTemp = (t) => { onOpenChange(false); navigate(`/portal/timetable?campus=${campusId}&temp=${t.id}`) }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Temporary timetables</DialogTitle>
            <DialogDescription>
              For an emergency or a single day: a copy of the timetable for chosen dates. Once issued, teachers and students
              get it on those dates (instead of the normal timetable and the rota).
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto">
            {temps === null && <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>}
            {temps?.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">None yet.</p>}
            {temps?.map((t) => (
              <button
                key={t.id} type="button" onClick={() => openTemp(t)}
                className="flex w-full items-start justify-between gap-3 rounded-lg border p-3 text-left text-sm hover:bg-muted/40"
              >
                <span>
                  <span className="block font-medium">{t.title}</span>
                  <span className="block text-xs text-muted-foreground">{t.dates.map(dayText).join(', ')} · {t.periods} periods{t.reason ? ` · ${t.reason}` : ''}</span>
                </span>
                <TempState temp={t} />
              </button>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
            <Button onClick={() => setNewOpen(true)}><Plus className="size-3.5" /> New temporary timetable</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <TempFormDialog
        open={newOpen} onOpenChange={setNewOpen} campusId={campusId} sessionId={sessionId} temps={temps ?? []}
        onSaved={(t) => openTemp(t)}
      />
    </>
  )
}

// The bar over the grid while a temporary timetable is open.
export function TempBar({ temp, campusId, sessionId, canManage, onChanged }) {
  const navigate = useNavigate()
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const run = async (fn, ok) => {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.success) { toast.error(r.message); return null }
    toast.success(ok)
    return r
  }
  const issue = async () => { const r = await run(() => issueTempService(campusId, temp.id), 'Issued: teachers and students get it on its dates'); if (r) onChanged(r.data.temp) }
  const withdraw = async () => { const r = await run(() => withdrawTempService(campusId, temp.id), 'Back to draft: the normal timetable applies on its dates'); if (r) onChanged(r.data.temp) }
  const remove = async () => {
    const r = await run(() => deleteTempService(campusId, temp.id), 'Temporary timetable deleted')
    if (r) navigate(`/portal/timetable?campus=${campusId}`)
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-500/10 px-4 py-2.5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon-sm" title="Back to the normal timetable" onClick={() => navigate(`/portal/timetable?campus=${campusId}`)}>
          <ArrowLeft className="size-4" />
        </Button>
        <CalendarRange className="size-5 shrink-0 text-amber-600" />
        <div>
          <p className="text-sm font-semibold">Temporary timetable: {temp.title} <TempState temp={temp} /></p>
          <p className="text-xs text-muted-foreground">For {temp.dates.map(dayText).join(', ')}{temp.reason ? ` · ${temp.reason}` : ''}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="outline" size="sm" nativeButton={false} render={<Link to={`/portal/timetable/preview?campus=${campusId}&temp=${temp.id}`} />}><Eye className="size-3.5" /> Preview & print</Button>
        {canManage && (
          <>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} disabled={busy}><Pencil className="size-3.5" /> Name & dates</Button>
            {temp.status === 'draft'
              ? <Button size="sm" onClick={issue} disabled={busy}><Send className="size-3.5" /> Issue</Button>
              : <Button variant="outline" size="sm" onClick={withdraw} disabled={busy}><Undo2 className="size-3.5" /> Withdraw to draft</Button>}
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmDelete(true)} disabled={busy}><Trash2 className="size-3.5" /> Delete</Button>
          </>
        )}
      </div>
      <TempFormDialog open={editOpen} onOpenChange={setEditOpen} campusId={campusId} sessionId={sessionId} temp={temp} onSaved={onChanged} />
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{temp.title}”?</AlertDialogTitle>
            <AlertDialogDescription>Its periods and lessons go. The normal timetable applies on its dates. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={remove}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
