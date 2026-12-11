import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createEntryTestService, updateEntryTestService, deleteEntryTestService } from '../services/entryTests.service'

// New / edit an entry (admission) test: the session the children will join, date, time, venue,
// test fee and pass percentage, slip instructions.
export default function TestDialog({ target, campusId, campusName, sessions, onClose, onSaved }) {
  const isNew = target && !target.id
  const key = target ? (target.id ?? 'new') : null
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  if (key !== null && formFor !== key) {
    setFormFor(key)
    setForm({
      sessionId: String(target.sessionId ?? sessions.find((s) => s.status === 'upcoming')?.id ?? sessions[0]?.id ?? ''),
      name: target.name ?? '',
      testDate: target.testDate ?? '',
      startTime: target.startTime ?? '09:00',
      venue: target.venue ?? '',
      feeAmount: String(target.feeAmount ?? 0),
      passPercent: String(target.passPercent ?? 40),
      instructions: target.instructions ?? 'Bring this slip and a pencil, eraser and sharpener. Reach the school 15 minutes before the test.',
    })
  }
  if (key === null && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)
  if (!target || !form) return null
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const invalid = !form.name.trim() || !form.sessionId || !(Number(form.passPercent) >= 1 && Number(form.passPercent) <= 100) || Number(form.feeAmount) < 0

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    const body = {
      name: form.name.trim(), testDate: form.testDate || null, startTime: form.startTime || null, venue: form.venue.trim() || null,
      feeAmount: Number(form.feeAmount) || 0, passPercent: Number(form.passPercent), instructions: form.instructions.trim() || null,
    }
    const result = isNew ? await createEntryTestService(campusId, { ...body, sessionId: Number(form.sessionId) }) : await updateEntryTestService(campusId, target.id, body)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(isNew ? 'Entry test created: now set the subjects of each class' : 'Saved')
    onClose()
    onSaved?.(result.data.test)
  }
  const remove = async () => {
    setSaving(true)
    const result = await deleteEntryTestService(campusId, target.id)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Entry test deleted')
    onClose()
    onSaved?.(null)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{isNew ? 'New entry test' : 'Edit entry test'}{campusName ? ` · ${campusName}` : ''}</DialogTitle>
            <DialogDescription>An admission test for children joining the school.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="et-name">Name</Label>
              <Input id="et-name" value={form.name} maxLength={120} autoFocus onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Admission Test 2027 (March)" />
            </div>
            <div className="space-y-1.5">
              <Label>Admission for session</Label>
              <Select value={form.sessionId} disabled={!isNew} onValueChange={(v) => set({ sessionId: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => sessions.find((s) => String(s.id) === v)?.name ?? (target.sessionName || 'Session')}</SelectValue></SelectTrigger>
                <SelectContent>{sessions.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name} ({s.status})</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Test date</Label>
              <DatePicker value={form.testDate} onChange={(v) => set({ testDate: v ?? '' })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="et-time">Starts at</Label>
              <Input id="et-time" type="time" value={form.startTime} onChange={(e) => set({ startTime: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="et-venue">Venue</Label>
              <Input id="et-venue" value={form.venue} maxLength={120} onChange={(e) => set({ venue: e.target.value })} placeholder="e.g. Main hall" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="et-fee">Test fee (Rs)</Label>
              <Input id="et-fee" type="number" min="0" value={form.feeAmount} onChange={(e) => set({ feeAmount: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="et-pass">Pass percentage</Label>
              <Input id="et-pass" type="number" min="1" max="100" value={form.passPercent} onChange={(e) => set({ passPercent: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="et-instr">Instructions on the roll number slip</Label>
              <Textarea id="et-instr" rows={2} value={form.instructions} maxLength={2000} onChange={(e) => set({ instructions: e.target.value })} />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {!isNew ? <Button type="button" variant="ghost" className="text-destructive" disabled={saving} onClick={remove}>Delete test</Button> : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving || invalid}>{saving ? 'Saving…' : isNew ? 'Create' : 'Save'}</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
