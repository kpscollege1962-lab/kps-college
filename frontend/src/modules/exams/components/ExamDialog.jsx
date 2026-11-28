import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { DatePicker } from '@/components/ui/date-picker'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { createExamService, updateExamService, deleteExamService } from '../services/exams.service'
import { KINDS, kindLabel } from '../utils/examFormat'

const DEFAULT_SCALE = [
  { grade: 'A1', min: 80, remark: 'Outstanding' },
  { grade: 'A', min: 70, remark: 'Excellent' },
  { grade: 'B', min: 60, remark: 'Very good' },
  { grade: 'C', min: 50, remark: 'Good' },
  { grade: 'D', min: 40, remark: 'Fair' },
  { grade: 'E', min: 33, remark: 'Satisfactory' },
  { grade: 'F', min: 0, remark: 'Fail' },
]

// New exam / edit exam: name, kind, dates, pass percentage, roll number prefix, admit card
// instructions and the grade scale (percentage bands, highest first; the last starts at 0%).
export default function ExamDialog({ target, campusId, sessionId, onClose, onSaved }) {
  const isNew = target && !target.id
  const key = target ? (target.id ?? 'new') : null
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  if (key !== null && formFor !== key) {
    setFormFor(key)
    setForm({
      name: target.name ?? '',
      kind: target.kind ?? 'test',
      startDate: target.startDate ?? '',
      endDate: target.endDate ?? '',
      passPercent: String(target.passPercent ?? 33),
      rollPrefix: target.rollPrefix ?? '',
      instructions: target.instructions ?? 'Bring your admit card to every paper.\nReach the examination hall 15 minutes before the paper starts.\nMobile phones are not allowed.',
      gradeScale: (target.gradeScale ?? DEFAULT_SCALE).map((g) => ({ ...g, min: String(g.min), remark: g.remark ?? '' })),
    })
  }
  if (key === null && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)
  if (!target || !form) return null

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const setGrade = (i, patch) => set({ gradeScale: form.gradeScale.map((g, j) => (j === i ? { ...g, ...patch } : g)) })
  const pass = Number(form.passPercent)
  const mins = form.gradeScale.map((g) => Number(g.min))
  const scaleError = form.gradeScale.some((g) => !g.grade.trim() || g.min === '' || Number(g.min) < 0 || Number(g.min) > 100)
    ? 'Every grade needs a name and a starting % (0 to 100)'
    : new Set(mins).size !== mins.length ? 'Two grades start at the same %'
      : !mins.includes(0) ? 'The lowest grade must start at 0%' : null
  const invalid = !form.name.trim() || !(pass >= 1 && pass <= 100) || Boolean(scaleError)
    || (form.startDate && form.endDate && form.endDate < form.startDate)

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    const body = {
      name: form.name.trim(), kind: form.kind, startDate: form.startDate || null, endDate: form.endDate || null,
      passPercent: pass, rollPrefix: form.rollPrefix.trim() || null, instructions: form.instructions.trim() || null,
      gradeScale: form.gradeScale.map((g) => ({ grade: g.grade.trim(), min: Number(g.min), remark: g.remark.trim() || null })),
    }
    const result = isNew
      ? await createExamService(campusId, { ...body, sessionId })
      : await updateExamService(campusId, target.id, body)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(isNew ? 'Exam created: now add the date sheet' : 'Exam saved')
    onClose()
    onSaved?.(result.data.exam)
  }

  const remove = async () => {
    setSaving(true)
    const result = await deleteExamService(campusId, target.id)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Exam deleted')
    onClose()
    onSaved?.(null)
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{isNew ? 'New exam' : 'Edit exam'}</DialogTitle>
            <DialogDescription>
              {isNew ? 'It starts as a draft: only the exam office sees it until you publish the date sheet.' : 'Changes show everywhere at once.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="exam-name">Name</Label>
              <Input id="exam-name" value={form.name} maxLength={120} autoFocus onChange={(e) => set({ name: e.target.value })} placeholder="e.g. First Term Examination 2026" />
            </div>
            <div className="space-y-1.5">
              <Label>Kind</Label>
              <Select value={form.kind} onValueChange={(v) => set({ kind: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => kindLabel(v)}</SelectValue></SelectTrigger>
                <SelectContent>{KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exam-pass">Pass percentage</Label>
              <Input id="exam-pass" type="number" min="1" max="100" step="any" value={form.passPercent} onChange={(e) => set({ passPercent: e.target.value })} />
              <p className="text-[11px] text-muted-foreground">Used for every paper that has no pass marks of its own.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Starts</Label>
              <DatePicker value={form.startDate} onChange={(v) => set({ startDate: v ?? '' })} />
            </div>
            <div className="space-y-1.5">
              <Label>Ends</Label>
              <DatePicker value={form.endDate} onChange={(v) => set({ endDate: v ?? '' })} />
              {form.startDate && form.endDate && form.endDate < form.startDate && <p className="text-xs text-destructive">Ends before it starts.</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exam-prefix">Roll number prefix (optional)</Label>
              <Input id="exam-prefix" value={form.rollPrefix} maxLength={10} onChange={(e) => set({ rollPrefix: e.target.value })} placeholder="e.g. FT-" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="exam-instr">Instructions on the admit card</Label>
              <Textarea id="exam-instr" rows={3} value={form.instructions} maxLength={2000} onChange={(e) => set({ instructions: e.target.value })} />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Grades (by percentage)</Label>
              <Button type="button" size="xs" variant="ghost" onClick={() => set({ gradeScale: [...form.gradeScale, { grade: '', min: '', remark: '' }] })}>
                <Plus className="mr-1 size-3.5" />Grade
              </Button>
            </div>
            <div className="space-y-1.5">
              {form.gradeScale.map((g, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input className="w-20" value={g.grade} maxLength={5} placeholder="A1" onChange={(e) => setGrade(i, { grade: e.target.value })} />
                  <span className="text-xs text-muted-foreground">from</span>
                  <Input className="w-20" type="number" min="0" max="100" step="any" value={g.min} onChange={(e) => setGrade(i, { min: e.target.value })} />
                  <span className="text-xs text-muted-foreground">%</span>
                  <Input className="flex-1" value={g.remark} maxLength={40} placeholder="Remark" onChange={(e) => setGrade(i, { remark: e.target.value })} />
                  <Button type="button" size="icon-sm" variant="ghost" disabled={form.gradeScale.length < 2}
                    onClick={() => set({ gradeScale: form.gradeScale.filter((_, j) => j !== i) })} title="Remove">
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            {scaleError && <p className="text-xs text-destructive">{scaleError}</p>}
            <p className="text-[11px] text-muted-foreground">A student who fails any paper gets the lowest grade overall and no position.</p>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {!isNew ? (
              <Button type="button" variant="ghost" className="text-destructive" disabled={saving} onClick={remove}>Delete exam</Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving || invalid}>{saving ? 'Saving…' : isNew ? 'Create exam' : 'Save'}</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
