import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { FileText, Loader2, UploadCloud } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { openPdf } from '../lib/pdf'
import { createMaterialService, updateMaterialService } from '../services/lecture.service'
import { fileSize } from '../utils/lectureFormat'
import { fromRows, rowProblems } from '../utils/chapterRows'
import ChaptersEditor from './ChaptersEditor'

const MAX_MB = 50
const OFFICE = 'office'

const startOf = (material, defaults) => ({
  classGroupId: String(material?.classGroup?.id ?? defaults?.classGroupId ?? ''),
  subjectId: String(material?.subject?.id ?? defaults?.subjectId ?? ''),
  staffId: material ? String(material.teacher?.id ?? OFFICE) : '',
  title: material?.title ?? '',
  description: material?.description ?? '',
  visible: material ? material.visibleToStudents : true,
})

// Upload a course PDF (new), or edit one (title, description, shown to students, teacher; or
// replace the file). New uploads can be split into chapters right away (optional).
export default function MaterialDialog({ open, onOpenChange, campusId, options, material, defaults, onDone }) {
  const [form, setForm] = useState(() => startOf(material, defaults))
  const [formFor, setFormFor] = useState({ open, material })
  const [file, setFile] = useState(null) // { file, doc, pages }
  const [rows, setRows] = useState([])
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState(null)
  const [dragOver, setDragOver] = useState(false)
  if (formFor.open !== open || formFor.material !== material) {
    setFormFor({ open, material })
    if (open) { setForm(startOf(material, defaults)); setFile(null); setRows([]); setProgress(null) }
  }
  const inputRef = useRef(null)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const editing = Boolean(material)

  const classes = options?.classes ?? []
  const cls = classes.find((c) => String(c.id) === form.classGroupId)
  // a teacher uploads for their own subjects; the office for any subject of the class
  const subjects = (cls?.subjects ?? []).filter((s) => options?.canManage || s.mine)
  const subj = subjects.find((s) => String(s.id) === form.subjectId)
  const teachers = subj?.teachers ?? []
  const writableClasses = classes.filter((c) => options?.canManage || c.subjects.some((s) => s.mine))

  const pick = async (f) => {
    if (!f) return
    if (!(f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) { toast.error('Choose a PDF file'); return }
    if (f.size > MAX_MB * 1024 * 1024) { toast.error(`The PDF is larger than ${MAX_MB} MB. Make it smaller (e.g. split it into parts) and try again.`); return }
    setReading(true)
    try {
      const doc = await openPdf(f)
      setFile((old) => { old?.doc?.destroy(); return { file: f, doc, pages: doc.numPages } })
      if (!form.title.trim()) set({ title: f.name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').slice(0, 200) })
    } catch {
      toast.error('This PDF could not be read. It may be damaged or password protected.')
    }
    setReading(false)
  }

  const close = (o) => {
    if (!o) file?.doc?.destroy()
    onOpenChange(o)
  }

  const problems = rowProblems(rows, file?.pages)
  const valid = form.classGroupId && form.subjectId && form.title.trim() && (editing || file) && !Object.keys(problems).length && progress === null

  const save = async () => {
    const fd = new FormData()
    fd.append('title', form.title.trim())
    fd.append('description', form.description.trim())
    fd.append('visibleToStudents', form.visible ? 'true' : 'false')
    if (!editing) {
      fd.append('classGroupId', form.classGroupId)
      fd.append('subjectId', form.subjectId)
      if (rows.length) fd.append('chapters', JSON.stringify(fromRows(rows)))
    }
    if (options?.canManage && form.staffId) fd.append('staffId', form.staffId === OFFICE ? '' : form.staffId)
    if (file) {
      fd.append('pageCount', String(file.pages))
      fd.append('file', file.file)
    }
    setProgress(0)
    const onProgress = (e) => { if (e.total) setProgress(Math.round((e.loaded / e.total) * 100)) }
    const r = editing
      ? await updateMaterialService(campusId, material.id, fd, onProgress)
      : await createMaterialService(campusId, fd, onProgress)
    setProgress(null)
    if (!r.success) { toast.error(r.message); return }
    toast.success(editing ? 'Saved' : 'Course content uploaded')
    file?.doc?.destroy()
    onOpenChange(false)
    onDone?.(editing ? material.id : r.data.id)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit course content' : 'Upload course content'}</DialogTitle>
          <DialogDescription>
            {editing
              ? 'Change the details, or upload a corrected PDF in place of the old one.'
              : 'A PDF (book, notes, slides) for a class and subject. You can split it into chapters now or later.'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label>Class</Label>
            <Select value={form.classGroupId} disabled={editing} onValueChange={(v) => set({ classGroupId: v, subjectId: '', staffId: '' })}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => (v ? <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name ?? material?.classGroup?.name)} ordinal /> : 'Choose the class')}</SelectValue></SelectTrigger>
              <SelectContent>{writableClasses.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Subject</Label>
            <Select
              value={form.subjectId}
              disabled={editing || !cls}
              onValueChange={(v) => {
                const s = subjects.find((x) => String(x.id) === v)
                const mineToo = s?.teachers?.some((t) => t.id === options?.staffId)
                set({ subjectId: v, staffId: options?.canManage ? (mineToo ? String(options.staffId) : s?.teachers?.length === 1 ? String(s.teachers[0].id) : OFFICE) : '' })
              }}
            >
              <SelectTrigger className="w-full"><SelectValue>{(v) => subjects.find((s) => String(s.id) === v)?.name ?? material?.subject?.name ?? 'Choose the subject'}</SelectValue></SelectTrigger>
              <SelectContent>{subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {options?.canManage && (
            <div className="space-y-1 sm:col-span-2">
              <Label>Teacher</Label>
              <Select value={form.staffId} onValueChange={(v) => set({ staffId: v })} disabled={!form.subjectId}>
                <SelectTrigger className="w-full">
                  <SelectValue>{(v) => (v === OFFICE ? 'Office upload (no teacher)' : teachers.find((t) => String(t.id) === v)?.name ?? material?.teacher?.name ?? 'Choose')}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={OFFICE}>Office upload (no teacher)</SelectItem>
                  {teachers.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">The teacher it belongs to can change it and sees it among their own uploads.</p>
            </div>
          )}
          <div className="space-y-1 sm:col-span-2">
            <Label>Title</Label>
            <Input value={form.title} maxLength={200} placeholder="e.g. Biology textbook (Punjab board)" onChange={(e) => set({ title: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label>Description (optional)</Label>
            <Textarea rows={2} value={form.description} maxLength={4000} onChange={(e) => set({ description: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Switch checked={form.visible} onCheckedChange={(v) => set({ visible: v })} />
            Students of this class can read it (My course content)
          </label>
        </div>

        {/* file */}
        <div
          className={cn(
            'flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-5 text-center transition',
            dragOver ? 'border-primary bg-primary/5' : 'border-border',
          )}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); pick(e.dataTransfer.files?.[0]) }}
        >
          {reading ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Reading the PDF…</p>
          ) : file ? (
            <div className="flex items-center gap-3 text-left">
              <FileText className="size-8 shrink-0 text-red-600" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{file.file.name}</p>
                <p className="text-xs text-muted-foreground">{file.pages} pages · {fileSize(file.file.size)}</p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>Change</Button>
            </div>
          ) : (
            <>
              <UploadCloud className="size-8 text-muted-foreground" />
              <p className="text-sm">{editing ? 'Drop a corrected PDF here to replace the file (optional)' : 'Drop the PDF here'}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>Choose PDF</Button>
              <p className="text-[11px] text-muted-foreground">PDF only, up to {MAX_MB} MB</p>
            </>
          )}
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
        </div>
        {editing && file && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            The new file replaces the old one. Chapters beyond its last page are removed, and writing saved on the whiteboard for the old file is cleared.
          </p>
        )}

        {!editing && file && (
          <section className="space-y-2">
            <p className="text-sm font-semibold">Split into chapters <span className="font-normal text-muted-foreground">(optional)</span></p>
            <ChaptersEditor rows={rows} onChange={setRows} pageCount={file.pages} doc={file.doc} />
          </section>
        )}

        {progress !== null && (
          <div className="space-y-1">
            <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="text-xs text-muted-foreground">{progress < 100 ? `Uploading… ${progress}%` : 'Saving…'}</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)} disabled={progress !== null}>Cancel</Button>
          <Button disabled={!valid} onClick={save}>{editing ? 'Save' : 'Upload'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
