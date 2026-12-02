import { useMemo, useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { Check, Pencil, Printer, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { syllabiService, saveSyllabusService, reviewSyllabusService, chaptersService, addChaptersService } from '../services/examContent.service'
import { REVIEW_STATUS } from '../utils/contentFormat'
import { shortDate } from '../utils/examFormat'
import { Empty, Stat } from '../components/Bits'
import { SyllabusPrint } from '../components/ContentPrint'
import ReturnDialog from '../components/ReturnDialog'

// Examination → Course articulation: what each paper of the exam covers (chapters from the
// chapter list + topics / pages). The subject teacher writes and submits it; the exam office
// approves it or sends it back. Approved syllabi show to students with the date sheet and print
// per class.
export default function SyllabusPage() {
  const { campusId, exam, printer, branding, canWriteContent } = useOutletContext()
  const q = useFeeQuery(exam ? `${campusId}|syl|${exam.id}` : null, () => syllabiService(campusId, exam.id))
  const papers = useMemo(() => q.data?.papers ?? [], [q.data])
  const canManage = q.data?.canManage
  const [editing, setEditing] = useState(null)
  const [returning, setReturning] = useState(null)
  const groups = useMemo(() => {
    const m = new Map()
    for (const p of papers) {
      if (!m.has(p.classGroupId)) m.set(p.classGroupId, { id: p.classGroupId, name: p.className, papers: [] })
      m.get(p.classGroupId).papers.push(p)
    }
    return [...m.values()]
  }, [papers])
  if (!exam) return null

  const counts = { total: papers.length, approved: papers.filter((p) => p.syllabus?.status === 'approved').length, waiting: papers.filter((p) => p.syllabus?.status === 'submitted').length }
  const review = async (p, approve, note) => {
    const result = await reviewSyllabusService(campusId, exam.id, p.paperId, { approve, note })
    if (!result.success) { toast.error(result.message); return false }
    toast.success(approve ? 'Syllabus approved' : 'Sent back to the teacher')
    q.reload()
    return true
  }
  const printClass = (g) => printer.print(<SyllabusPrint exam={exam} classes={[g]} titleUrl={branding.titleUrl} />, 'portrait')

  const writing = canWriteContent
  return (
    <div className={cn('grid items-start gap-4', writing && 'lg:grid-cols-[24rem_minmax(0,1fr)]')}>
      {writing && (
        <div className="lg:sticky lg:top-4">
          <SyllabusEditor target={editing} papers={papers} onPick={setEditing} campusId={campusId} examId={exam.id} canManage={canManage}
            onSaved={() => { setEditing(null); q.reload() }} />
        </div>
      )}
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="grid grid-cols-3 gap-2 sm:w-[26rem]">
          <Stat label="Papers" value={counts.total} />
          <Stat label="Approved" value={counts.approved} tone={counts.total && counts.approved === counts.total ? 'good' : null} />
          <Stat label="Waiting for approval" value={counts.waiting} tone={counts.waiting ? 'warn' : null} />
        </div>
        <Button type="button" size="sm" variant="outline" className="ml-auto" disabled={!groups.length}
          onClick={() => printer.print(<SyllabusPrint exam={exam} classes={groups} titleUrl={branding.titleUrl} />, 'portrait')}>
          <Printer className="mr-1 size-3.5" />Print all classes
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">Students see a syllabus once it is approved and the date sheet is published.</p>

      {q.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {q.error && <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>}
      {q.data && !papers.length && <Empty>{canManage ? 'No papers in the date sheet yet.' : 'You teach none of the subjects in this exam.'}</Empty>}

      {groups.map((g) => (
        <div key={g.id} className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex items-center border-b border-border px-4 py-2">
            <p className="font-semibold"><RichText text={classNameText(g.name)} ordinal /> class</p>
            <Button type="button" size="xs" variant="ghost" className="ml-auto" onClick={() => printClass(g)}><Printer className="mr-1 size-3.5" />Print</Button>
          </div>
          <div className="divide-y divide-border">
            {g.papers.map((p) => {
              const st = p.syllabus?.status ?? 'none'
              const meta = REVIEW_STATUS[st]
              return (
                <div key={p.paperId} className="space-y-1.5 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{p.subject}</p>
                    <span className="text-xs text-muted-foreground">{shortDate(p.date)}</span>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', meta?.className ?? 'bg-muted text-muted-foreground')}>{meta?.label ?? 'Not written yet'}</span>
                    <div className="ml-auto flex gap-1">
                      {canManage && st === 'submitted' && (
                        <>
                          <Button type="button" size="xs" onClick={() => review(p, true)}><Check className="mr-1 size-3.5" />Approve</Button>
                          <Button type="button" size="xs" variant="outline" onClick={() => setReturning(p)}><Undo2 className="mr-1 size-3.5" />Send back</Button>
                        </>
                      )}
                      {canManage && st === 'approved' && (
                        <Button type="button" size="xs" variant="ghost" onClick={() => setReturning(p)}><Undo2 className="mr-1 size-3.5" />Send back</Button>
                      )}
                      {canWriteContent && (canManage || st !== 'approved') && (
                        <Button type="button" size="xs" variant="outline" onClick={() => setEditing(p)}><Pencil className="mr-1 size-3.5" />{p.syllabus ? 'Edit' : 'Write'}</Button>
                      )}
                    </div>
                  </div>
                  {p.syllabus?.returnNote && st === 'draft' && <p className="text-xs text-amber-700 dark:text-amber-400">Sent back: {p.syllabus.returnNote}</p>}
                  {p.syllabus && (
                    <div className="text-sm">
                      {p.syllabus.chapters.length > 0 && (
                        <p className="flex flex-wrap gap-1">
                          {p.syllabus.chapters.map((c) => <span key={c.id} className="rounded-md bg-muted px-1.5 py-0.5 text-xs">Ch. {c.number}: {c.title}</span>)}
                        </p>
                      )}
                      {p.syllabus.details && <p dir="auto" className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground"><RichText text={p.syllabus.details} /></p>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}

    </div>
      <ReturnDialog target={returning} onClose={() => setReturning(null)} onReturn={(note) => review(returning, false, note)} />
    </div>
  )
}

// The writing panel (left): pick a paper, tick its chapters, add topics / pages; save or submit.
function SyllabusEditor({ target, papers, onPick, campusId, examId, canManage, onSaved }) {
  const onClose = () => onPick(null)
  const level = target?.level
  const chaptersQ = useFeeQuery(target ? `${campusId}|chapters|${target.subjectId}-${level}` : null,
    () => chaptersService(campusId, { subjectId: target.subjectId, level }))
  const chapters = chaptersQ.data?.chapters ?? []
  const [picked, setPicked] = useState([])
  const [details, setDetails] = useState('')
  const [newChapter, setNewChapter] = useState('')
  const [saving, setSaving] = useState(false)
  const [openFor, setOpenFor] = useState(null)
  if (target && openFor !== target.paperId) {
    setOpenFor(target.paperId)
    setPicked(target.syllabus?.chapterIds ?? [])
    setDetails(target.syllabus?.details ?? '')
    setNewChapter('')
  }
  if (!target && openFor !== null) setOpenFor(null)
  if (!target) {
    const open = papers.filter((p) => canManage || p.syllabus?.status !== 'approved')
    return (
      <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <p className="font-semibold">Write the course articulation</p>
        <p className="text-sm text-muted-foreground">Choose a paper to write what it covers.</p>
        <div className="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
          {open.map((p) => (
            <button key={p.paperId} type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
              <span><RichText text={classNameText(p.className)} ordinal /> · {p.subject}</span>
              <span className="text-[11px] text-muted-foreground">{p.syllabus ? REVIEW_STATUS[p.syllabus.status]?.label : 'Not written'}</span>
            </button>
          ))}
          {!open.length && <p className="px-3 py-4 text-center text-sm text-muted-foreground">Nothing left to write.</p>}
        </div>
      </div>
    )
  }

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const addChapter = async () => {
    if (!newChapter.trim()) return
    const result = await addChaptersService(campusId, { subjectId: target.subjectId, level, titles: [newChapter.trim()] })
    if (!result.success) { toast.error(result.message); return }
    const added = result.data.chapters[result.data.chapters.length - 1]
    if (added) setPicked((p) => [...p, added.id])
    setNewChapter('')
    chaptersQ.reload()
  }
  const save = async (submit) => {
    setSaving(true)
    const result = await saveSyllabusService(campusId, examId, target.paperId, { chapterIds: picked, details: details.trim() || null, submit })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(submit ? (canManage ? 'Saved and approved' : 'Sent to the exam office') : 'Saved')
    onSaved()
  }

  return (
    <div className="space-y-3 rounded-2xl border-2 border-primary/40 bg-card p-4">
        <div>
          <p className="font-semibold">{target.subject} · <RichText text={classNameText(target.className)} ordinal /></p>
          <p className="text-xs text-muted-foreground">Tick the chapters this paper covers and add topics or page numbers if needed.</p>
        </div>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Chapters</Label>
            {chaptersQ.loading && <Skeleton className="h-20 w-full" />}
            {chaptersQ.data && !chapters.length && <p className="text-xs text-muted-foreground">No chapters yet for this subject: add them below (or in the Question bank).</p>}
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {chapters.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={picked.includes(c.id)} onCheckedChange={() => toggle(c.id)} />
                  {c.number}. {c.title}
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <Input value={newChapter} maxLength={200} placeholder="Add a chapter…" onChange={(e) => setNewChapter(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addChapter() } }} />
              <Button type="button" variant="outline" disabled={!newChapter.trim()} onClick={addChapter}>Add</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="syl-details">Topics, exercises or pages (optional)</Label>
            <Textarea id="syl-details" rows={4} dir="auto" value={details} maxLength={4000} onChange={(e) => setDetails(e.target.value)} placeholder="e.g. Exercise 2.1 to 2.4, pages 15-48, poem 'My School'" />
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>Back</Button>
          <Button type="button" variant="outline" disabled={saving} onClick={() => save(false)}>Save draft</Button>
          <Button type="button" disabled={saving || (!picked.length && !details.trim())} onClick={() => save(true)}>
            {canManage ? 'Save & approve' : 'Submit to exam office'}
          </Button>
        </div>
    </div>
  )
}
