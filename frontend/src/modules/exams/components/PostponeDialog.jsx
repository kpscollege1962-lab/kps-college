import { useState } from 'react'
import { toast } from 'sonner'
import { CalendarClock, Megaphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { classNameText } from '@/modules/homework/utils/labels'
import { postponePaperService } from '../services/exams.service'
import { shortDate, timeRange } from '../utils/examFormat'

const QUICK_REASONS = ['Heavy rain / weather', 'Public holiday announced', 'Strike / road closure', 'Clash with another event']

// Date sheet → "Postpone a paper": a later date (and time), a reason, and who is told. The students
// of the class get an important announcement (Home, Announcements and the pop-up with a sound);
// staff optionally. A both-campus exam moves the same paper at the other campus too.
export default function PostponeDialog({ open, onOpenChange, campusId, exam, cls, onDone }) {
  const papers = cls.papers.filter((p) => p.date)
  const [paperId, setPaperId] = useState(() => String(papers.find((p) => p.date >= toLocalDateString())?.id ?? papers[0]?.id ?? ''))
  const paper = papers.find((p) => String(p.id) === paperId)
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState(paper?.startTime ?? '')
  const [reason, setReason] = useState('')
  const [tellStudents, setTellStudents] = useState(true)
  const [tellStaff, setTellStaff] = useState(false)
  const [bothCampuses, setBothCampuses] = useState(true)
  const [busy, setBusy] = useState(false)
  const className = classNameText(cls.name)

  const pickPaper = (v) => {
    setPaperId(v)
    setStartTime(papers.find((p) => String(p.id) === v)?.startTime ?? '')
  }
  const later = paper && date && `${date} ${startTime || '00:00'}` > `${paper.date} ${paper.startTime || '00:00'}`
  const past = date && date < toLocalDateString()

  const submit = async () => {
    setBusy(true)
    const r = await postponePaperService(campusId, exam.id, paper.id, {
      date, startTime: startTime || null, reason: reason.trim() || null, tellStudents, tellStaff, bothCampuses: Boolean(exam.schoolExamId) && bothCampuses,
    })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    const d = r.data
    const other = (d.others ?? []).map((o) => (o.moved ? `also moved at ${o.campus}` : `not moved at ${o.campus}: ${o.why}`)).join('; ')
    toast.success(`${paper.subject} moved to ${shortDate(d.date)}${d.notices ? `; ${d.notices} announcement${d.notices === 1 ? '' : 's'} sent` : ''}${other ? `; ${other}` : ''}`, { duration: 8000 })
    onDone()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CalendarClock className="size-5" />Postpone a paper</DialogTitle>
          <DialogDescription>{className} class · {exam.name}. The paper moves to the new date and shows &ldquo;Postponed&rdquo; on the date sheet.</DialogDescription>
        </DialogHeader>
        {!papers.length ? <p className="text-sm text-muted-foreground">No paper of this class has a date yet.</p> : (
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label>Paper</Label>
              <Select value={paperId} onValueChange={pickPaper}>
                <SelectTrigger><SelectValue>{() => (paper ? `${paper.subject} · ${shortDate(paper.date)}${paper.startTime ? ` · ${timeRange(paper.startTime, paper.durationMinutes)}` : ''}` : 'Choose')}</SelectValue></SelectTrigger>
                <SelectContent>
                  {papers.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.subject} · {shortDate(p.date)}{p.postponedFrom ? ' (postponed before)' : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label>New date</Label>
                <DatePicker value={date} onChange={(v) => setDate(v ?? '')} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="pp-time">Starts at</Label>
                <Input id="pp-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
            </div>
            {past && <p className="text-xs text-destructive">The new date cannot be in the past.</p>}
            {date && !past && !later && <p className="text-xs text-destructive">Choose a date / time later than the present one ({shortDate(paper?.date)}).</p>}
            <div className="grid gap-1.5">
              <Label htmlFor="pp-reason">Reason (told to the students)</Label>
              <Textarea id="pp-reason" rows={2} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why it is postponed" />
              <div className="flex flex-wrap gap-1">
                {QUICK_REASONS.map((q) => (
                  <button key={q} type="button" onClick={() => setReason(q)} className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted">{q}</button>
                ))}
              </div>
            </div>
            <div className="space-y-2 rounded-xl border p-3">
              <p className="flex items-center gap-1.5 text-sm font-medium"><Megaphone className="size-4" />Tell people</p>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Students of {className} <span className="block text-xs text-muted-foreground">Important announcement with a pop-up and sound, until the paper day</span></span>
                <Switch checked={tellStudents} onCheckedChange={setTellStudents} />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                <span>Staff of the campus</span>
                <Switch checked={tellStaff} onCheckedChange={setTellStaff} />
              </label>
              {exam.schoolExamId && (
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>At both campuses <span className="block text-xs text-muted-foreground">The same paper at the other campus moves too (and its students are told)</span></span>
                  <Switch checked={bothCampuses} onCheckedChange={setBothCampuses} />
                </label>
              )}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" disabled={busy || !paper || !date || past || !later} onClick={submit}>
            {busy ? 'Postponing…' : tellStudents || tellStaff ? 'Postpone and announce' : 'Postpone'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
