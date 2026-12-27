import { useState } from 'react'
import { toast } from 'sonner'
import { Paperclip } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { CATEGORIES, ACTIONS, localToday } from '../utils/discipline'
import PersonPicker from './PersonPicker'
import { createRecordService, createStudentRecordService, rulesService } from '../services/discipline.service'

const NO_RULE = 'none'

// Add a disciplinary record (+ an optional photo / PDF). Either on a campus (person picked here, or
// `person` given: the staff profile), or on a student's profile (`studentId`: the student's campus).
// Nobody edits a record afterwards; only the Super Admin deletes a wrong one.
export default function RecordDialog({ open, onClose, onSaved, campusId, kind: fixedKind, person: fixedPerson, studentId, allowStaff }) {
  const [kind, setKind] = useState(fixedKind ?? 'student')
  const [person, setPerson] = useState(fixedPerson ?? null)
  const [form, setForm] = useState({ incidentDate: localToday(), category: '', title: '', details: '', actionTaken: '', ruleId: NO_RULE })
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const rules = useFeeQuery(open && campusId ? `${campusId}|discipline-rules` : null, () => rulesService(campusId))
  const ruleList = rules.data ?? []
  const onProfile = Boolean(studentId)
  const ready = (onProfile || person) && form.category && form.title.trim() && form.incidentDate

  const save = async () => {
    setBusy(true)
    const data = {
      incidentDate: form.incidentDate, category: form.category, title: form.title.trim(), details: form.details.trim(),
      actionTaken: form.actionTaken.trim(), ruleId: form.ruleId === NO_RULE ? undefined : form.ruleId,
    }
    const res = onProfile
      ? await createStudentRecordService(studentId, data, file)
      : await createRecordService(campusId, { ...data, kind, ...(kind === 'staff' ? { staffId: person.id } : { studentId: person.id }) }, file)
    setBusy(false)
    if (!res.success) { toast.error(res.message); return }
    toast.success('Record added to the profile')
    onSaved?.(res.data)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a disciplinary record</DialogTitle>
          <DialogDescription>It goes on the profile and cannot be changed afterwards. Only the Super Admin can delete a wrong entry.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {!onProfile && !fixedPerson && (
            <div className="space-y-1.5">
              {allowStaff && (
                <div className="flex gap-1">
                  {[['student', 'Student'], ['staff', 'Staff member']].map(([v, l]) => (
                    <Button key={v} type="button" size="xs" variant={kind === v ? 'default' : 'outline'} onClick={() => { setKind(v); setPerson(null) }}>{l}</Button>
                  ))}
                </div>
              )}
              <Label>{kind === 'staff' ? 'Staff member' : 'Student'}</Label>
              <PersonPicker campusId={campusId} kind={kind} value={person} onChange={setPerson} />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>Date</Label>
              <Input type="date" value={form.incidentDate} max={localToday()} onChange={(e) => set({ incidentDate: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Kind</Label>
              <Select value={form.category || null} onValueChange={(v) => v && set({ category: v })}>
                <SelectTrigger className="w-full"><SelectValue placeholder="Choose">{(v) => CATEGORIES[v] ?? 'Choose'}</SelectValue></SelectTrigger>
                <SelectContent>{Object.entries(CATEGORIES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>What happened</Label>
            <Input value={form.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Fight in the playground during break" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Details <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Textarea rows={3} value={form.details} maxLength={5000} onChange={(e) => set({ details: e.target.value })} />
          </div>
          {ruleList.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label>Rule broken <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Select value={form.ruleId} onValueChange={(v) => v && set({ ruleId: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === NO_RULE ? 'None' : ruleList.find((r) => String(r.id) === String(v))?.title)}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_RULE}>None</SelectItem>
                  {ruleList.map((r, i) => <SelectItem key={r.id} value={String(r.id)}>{i + 1}. {r.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label>Action taken <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <Input value={form.actionTaken} maxLength={300} onChange={(e) => set({ actionTaken: e.target.value })} />
            <div className="flex flex-wrap gap-1">
              {ACTIONS.map((a) => <Button key={a} type="button" size="xs" variant="outline" onClick={() => set({ actionTaken: form.actionTaken ? `${form.actionTaken}, ${a}` : a })}>{a}</Button>)}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Upload <span className="font-normal text-muted-foreground">(optional: photo or PDF, up to 10 MB)</span></Label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm hover:bg-accent/30">
              <Paperclip className="size-4 text-muted-foreground" />
              <span className="truncate">{file ? file.name : 'Choose a file (letter, photo, written statement…)'}</span>
              <input type="file" className="hidden" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={save} disabled={!ready || busy}>{busy ? 'Saving…' : 'Add record'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
