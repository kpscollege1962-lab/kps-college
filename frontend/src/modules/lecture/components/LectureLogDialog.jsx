import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { materialsService, createLogService, updateLogService } from '../services/lecture.service'
import { pagesText, todayIso } from '../utils/lectureFormat'

const NONE = 'none'

const startOf = (log, initial) => ({
  taughtOn: log?.taughtOn ?? initial?.taughtOn ?? todayIso(),
  classGroupId: String(log?.classGroup?.id ?? initial?.classGroupId ?? ''),
  sectionId: String(log?.section?.id ?? initial?.sectionId ?? ''),
  subjectId: String(log?.subject?.id ?? initial?.subjectId ?? ''),
  staffId: String(log?.teacher?.id ?? initial?.staffId ?? ''),
  materialId: String(log?.material?.id ?? initial?.materialId ?? NONE),
  chapterId: String(log?.chapter?.id ?? initial?.chapterId ?? NONE),
  pages: log?.pages ?? initial?.pages ?? '',
  topic: log?.topic ?? initial?.topic ?? '',
  notes: log?.notes ?? '',
})

// Record a lecture ("what I taught today"): class + section, subject, date, course file + chapter
// and pages, topic, notes. Teachers record their own classes; the office may record for a teacher.
export default function LectureLogDialog({ open, onOpenChange, campusId, options, initial, log, onSaved }) {
  const [form, setForm] = useState(() => startOf(log, initial))
  const [formFor, setFormFor] = useState({ open, log, initial })
  if (formFor.open !== open || formFor.log !== log || formFor.initial !== initial) {
    setFormFor({ open, log, initial })
    if (open) setForm(startOf(log, initial))
  }
  const [saving, setSaving] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const classes = options?.classes ?? []
  const cls = classes.find((c) => String(c.id) === form.classGroupId)
  const subjects = cls?.subjects ?? []
  const subj = subjects.find((s) => String(s.id) === form.subjectId)
  const sections = subj?.sections ?? []
  const teachers = subj?.teachers ?? []
  const canManage = !!options?.canManage

  const mats = useFeeQuery(open && campusId && form.classGroupId && form.subjectId ? `${campusId}|log-mats|${form.classGroupId}|${form.subjectId}` : null,
    () => materialsService(campusId, { classGroupId: form.classGroupId, subjectId: form.subjectId }))
  const materials = mats.data?.materials ?? []
  const material = materials.find((m) => String(m.id) === form.materialId)
  const chapters = material?.chapters ?? []

  const pickClass = (v) => set({ classGroupId: v, subjectId: '', sectionId: '', materialId: NONE, chapterId: NONE, staffId: '' })
  const pickSubject = (v) => {
    const s = subjects.find((x) => String(x.id) === v)
    set({ subjectId: v, sectionId: s?.sections?.length === 1 ? String(s.sections[0].id) : '', materialId: NONE, chapterId: NONE, staffId: '' })
  }
  const pickChapter = (v) => {
    const c = chapters.find((x) => String(x.id) === v)
    set({ chapterId: v, ...(c && !form.pages ? { pages: c.startPage === c.endPage ? String(c.startPage) : `${c.startPage}-${c.endPage}` } : {}) })
  }

  const valid = form.taughtOn && form.classGroupId && form.subjectId && (sections.length === 0 || form.sectionId)
    && (form.materialId !== NONE || form.topic.trim())

  const save = async () => {
    setSaving(true)
    const body = {
      taughtOn: form.taughtOn,
      classGroupId: Number(form.classGroupId),
      subjectId: Number(form.subjectId),
      sectionId: form.sectionId ? Number(form.sectionId) : null,
      materialId: form.materialId !== NONE ? Number(form.materialId) : null,
      chapterId: form.materialId !== NONE && form.chapterId !== NONE ? Number(form.chapterId) : null,
      pages: form.pages.trim() || null,
      topic: form.topic.trim() || null,
      notes: form.notes.trim() || null,
      ...(canManage ? { staffId: form.staffId ? Number(form.staffId) : null } : {}),
    }
    const r = log ? await updateLogService(campusId, log.id, body) : await createLogService(campusId, body)
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(log ? 'Lecture saved' : 'Lecture recorded')
    onSaved?.(r.data.log)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{log ? 'Edit lecture record' : 'Record a lecture'}</DialogTitle>
          <DialogDescription>What was taught, in which class and from which part of the course.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>Date</Label>
            <Input type="date" value={form.taughtOn} max={todayIso()} onChange={(e) => set({ taughtOn: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Class</Label>
            <Select value={form.classGroupId} onValueChange={pickClass}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => (v ? <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal /> : 'Choose')}</SelectValue></SelectTrigger>
              <SelectContent>{classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Subject</Label>
            <Select value={form.subjectId} onValueChange={pickSubject} disabled={!cls}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => subjects.find((s) => String(s.id) === v)?.name ?? 'Choose'}</SelectValue></SelectTrigger>
              <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Section</Label>
            <Select value={form.sectionId} onValueChange={(v) => set({ sectionId: v })} disabled={!sections.length}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => sections.find((s) => String(s.id) === v)?.name ?? (sections.length ? 'Choose' : '—')}</SelectValue></SelectTrigger>
              <SelectContent>{sections.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {canManage && (
            <div className="space-y-1 sm:col-span-2">
              <Label>Teacher</Label>
              <Select value={form.staffId} onValueChange={(v) => set({ staffId: v })} disabled={!teachers.length}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => teachers.find((t) => String(t.id) === v)?.name ?? 'Choose the teacher'}</SelectValue></SelectTrigger>
                <SelectContent>{teachers.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1 sm:col-span-2">
            <Label>Course file</Label>
            <Select value={form.materialId} onValueChange={(v) => set({ materialId: v, chapterId: NONE })} disabled={!form.subjectId}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => (v === NONE ? 'None (write the topic below)' : materials.find((m) => String(m.id) === v)?.title ?? log?.material?.title ?? 'Course file')}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>None (write the topic below)</SelectItem>
                {materials.map((m) => <SelectItem key={m.id} value={String(m.id)}>{m.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {form.materialId !== NONE && (
            <div className="space-y-1">
              <Label>Chapter</Label>
              <Select value={form.chapterId} onValueChange={pickChapter} disabled={!chapters.length}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === NONE ? (chapters.length ? 'Whole file / none' : 'No chapters') : (() => { const c = chapters.find((x) => String(x.id) === v); return c ? `${c.number}. ${c.title}` : 'Chapter' })())}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Whole file / none</SelectItem>
                  {chapters.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.number}. {c.title} ({pagesText(c.startPage, c.endPage)})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1">
            <Label>Pages taught</Label>
            <Input value={form.pages} maxLength={60} placeholder="e.g. 12-15" onChange={(e) => set({ pages: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Topic {form.materialId === NONE && <span className="text-destructive">*</span>}</Label>
            <Input value={form.topic} maxLength={255} placeholder="e.g. Photosynthesis: light reaction" onChange={(e) => set({ topic: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Notes (optional)</Label>
            <Textarea rows={2} value={form.notes} maxLength={4000} placeholder="Homework given, what to revise next time…" onChange={(e) => set({ notes: e.target.value })} />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={!valid || saving} onClick={save}>{saving ? 'Saving…' : log ? 'Save' : 'Record lecture'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
