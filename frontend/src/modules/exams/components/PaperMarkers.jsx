import { useState } from 'react'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { addExamSubjectService } from '../services/examExtras.service'
import { defaultTeachers, effectiveMarker } from '../utils/paperMarkers'

// Date sheet → "+ Add exam subject": pick an exam subject of the school, or type a new one. A new
// one is kept on the EXAM side only (never in the timetable). "Paper of" (optional, `parents` =
// the taught subjects of the class / level) makes it that subject's paper: its timetable teacher
// enters the marks. onAdded({ id, name, … }).
export function AddExamSubjectDialog({ open, onClose, campusId, addable, parents = [], onAdded }) {
  const [text, setText] = useState('')
  const [parentId, setParentId] = useState('')
  const [saving, setSaving] = useState(false)
  const q = text.trim().toLowerCase()
  const matches = addable.filter((x) => !q || x.name.toLowerCase().includes(q))
  const exact = addable.find((x) => x.name.toLowerCase() === q)
  const close = () => { if (saving) return; setText(''); setParentId(''); onClose() }
  const pick = (x) => { setText(''); setParentId(''); onAdded(x) }
  const parentName = parents.find((x) => String(x.id) === parentId)?.name
  const create = async () => {
    setSaving(true)
    const result = await addExamSubjectService(campusId, text.trim(), parentId ? Number(parentId) : null)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    if (result.data.created) toast.success(result.data.subject.splitFrom
      ? `${result.data.subject.name} added as a paper of ${result.data.subject.splitFrom}: its teacher enters the marks`
      : `${result.data.subject.name} added as an exam subject (not in the timetable)`)
    pick(result.data.subject)
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add an exam subject</DialogTitle>
          <DialogDescription>
            A paper this class does not have in its timetable (General Viva, Nazira…). A new name is saved as an exam subject only:
            it never appears in the timetable. Next you choose who enters its marks.
          </DialogDescription>
        </DialogHeader>
        <Input autoFocus value={text} maxLength={100} placeholder="Type or search the subject" onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && q.length >= 2) { e.preventDefault(); if (exact) pick(exact); else create() } }} />
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {matches.map((x) => (
            <button key={x.id} type="button" onClick={() => pick(x)}
              className="flex w-full items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-left text-sm hover:border-primary hover:bg-primary/5">
              <span>{x.name}</span>
              <span className="text-[11px] text-muted-foreground">{x.splitFrom ? `paper of ${x.splitFrom}` : x.examOnly ? 'exam subject' : 'timetable subject'}</span>
            </button>
          ))}
          {!matches.length && !q && <p className="text-sm text-muted-foreground">Type the name of the new exam subject.</p>}
        </div>
        {q.length >= 2 && !exact && (
          <div className="space-y-2 rounded-lg border border-dashed border-border p-2">
            {parents.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium">Paper of <span className="font-normal text-muted-foreground">(optional)</span></p>
                <Select value={parentId} onValueChange={(v) => setParentId(v === 'none' ? '' : v)}>
                  <SelectTrigger className="h-8"><SelectValue>{() => parentName ?? 'No: a subject of its own (General Viva, Nazira…)'}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No: a subject of its own (General Viva, Nazira…)</SelectItem>
                    <SelectSeparator />
                    {parents.map((x) => <SelectItem key={x.id} value={String(x.id)}>{x.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {parentName ? `The ${parentName} teacher of each section enters its marks: nothing to choose.` : 'You choose who enters its marks next.'}
                </p>
              </div>
            )}
            <Button type="button" variant="outline" className="w-full" disabled={saving} onClick={create}>
              <Plus className="mr-1 size-4" />{saving ? 'Adding…' : parentName ? `Add “${text.trim()}” as a paper of ${parentName}` : `Add “${text.trim()}” as a new exam subject`}
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={close} disabled={saving}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const valueOf = (m, own) => {
  if (!m) return ''
  if (m.mode === 'office') return 'office'
  if (m.mode === 'staff') return `s${m.staffId}`
  return own.length ? 'teacher' : ''
}
const choiceOf = (v) => (v === 'office' ? { mode: 'office', staffId: null } : v.startsWith('s') ? { mode: 'staff', staffId: Number(v.slice(1)) } : { mode: 'teacher', staffId: null })

// "Who enters the marks?" of ONE paper for a list of sections (one class, several classes or both
// campuses). lines [{ sectionId, label, own: [{ id, name }] (timetable teachers), staff (the
// teachers of that section's campus), current: effective marker | null }]. Every line must be
// chosen. onSave([{ sectionId, mode, staffId }]).
export function MarkerLinesDialog({ open, onClose, title, description, lines, onSave }) {
  const [picked, setPicked] = useState(() => Object.fromEntries(lines.map((l) => [l.sectionId, valueOf(l.current, l.own)])))
  const missing = lines.filter((l) => !picked[l.sectionId])
  const nameOf = (l, v) => {
    if (!v) return 'Choose…'
    if (v === 'teacher') return `Timetable teacher: ${l.own.map((t) => t.name).join(', ')}`
    if (v === 'office') return 'Exam office'
    return l.staff.find((s) => `s${s.id}` === v)?.name ?? 'A teacher'
  }
  // "same for all": a named teacher only when every line has the same teachers (one campus)
  const oneStaff = lines.every((l) => l.staff === lines[0]?.staff)
  const anyOwn = lines.some((l) => l.own.length)
  const setAll = (v) => setPicked(Object.fromEntries(lines.map((l) => [l.sectionId, v === 'teacher' && !l.own.length ? picked[l.sectionId] : v])))
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description} That teacher fills its award list, uploads the paper and sees the results of the paper.</DialogDescription>
        </DialogHeader>
        {lines.length > 1 && (
          <div className="flex items-center gap-2 rounded-lg bg-muted/50 p-2">
            <span className="w-28 shrink-0 text-xs font-medium text-muted-foreground">All of them</span>
            <Select value="" onValueChange={(v) => v && setAll(v)}>
              <SelectTrigger className="h-8 min-w-0 flex-1"><SelectValue>{() => 'Same for every section…'}</SelectValue></SelectTrigger>
              <SelectContent>
                {anyOwn && <SelectItem value="teacher">Their timetable teacher</SelectItem>}
                <SelectItem value="office">Exam office</SelectItem>
                {oneStaff && lines[0]?.staff.length > 0 && <SelectSeparator />}
                {oneStaff && lines[0]?.staff.map((s) => <SelectItem key={s.id} value={`s${s.id}`}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto pr-1">
          {lines.map((l) => {
            const v = picked[l.sectionId]
            return (
              <div key={l.sectionId} className="flex items-center gap-2">
                <span className="w-28 shrink-0 text-sm font-medium leading-tight">{l.label}</span>
                <Select value={v} onValueChange={(nv) => nv && setPicked((p) => ({ ...p, [l.sectionId]: nv }))}>
                  <SelectTrigger className={cn('h-8 min-w-0 flex-1', !v && 'border-destructive text-destructive')}>
                    <SelectValue>{(x) => nameOf(l, x)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {l.own.length > 0 && <SelectItem value="teacher">Timetable teacher: {l.own.map((t) => t.name).join(', ')}</SelectItem>}
                    <SelectItem value="office">Exam office</SelectItem>
                    {l.staff.length > 0 && <SelectSeparator />}
                    {l.staff.map((s) => <SelectItem key={s.id} value={`s${s.id}`}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )
          })}
          {!lines.length && <p className="text-sm text-muted-foreground">No sections yet.</p>}
        </div>
        {missing.length > 0 && <p className="text-xs text-destructive">Still to choose: {missing.length} section(s)</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Later</Button>
          <Button type="button" disabled={missing.length > 0} onClick={() => onSave(lines.map((l) => ({ sectionId: l.sectionId, ...choiceOf(picked[l.sectionId]) })))}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// One class of the campus date sheet: every section of `cls`
export function MarkersDialog({ open, onClose, cls, subject, markers, choices, staff, onSave, isNew = false }) {
  const lines = cls.sections.map((sec) => ({
    sectionId: sec.id, label: `Section ${sec.name}`, own: defaultTeachers(markers, subject.id, sec.id), staff,
    current: effectiveMarker(markers, choices, staff, subject.id, sec.id),
  }))
  return (
    <MarkerLinesDialog open={open} onClose={onClose} lines={lines} onSave={onSave}
      title={`Who enters the marks of ${subject.name}?`}
      description={<><RichText text={classNameText(cls.name)} ordinal /> class. {isNew ? 'This paper is not in the class timetable: choose a teacher (or the exam office) for each section.' : 'Choose for each section.'}</>} />
  )
}
