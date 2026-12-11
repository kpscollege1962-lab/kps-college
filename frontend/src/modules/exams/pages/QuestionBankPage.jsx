import { useMemo, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import {
  contentSubjectsService, chaptersService, addChaptersService, updateChapterService, deleteChapterService,
  questionsService, deleteQuestionService,
} from '../services/examContent.service'
import { DIFFICULTY, QUESTION_TYPES, difficultyLabel, subjectKey, typeLabel } from '../utils/contentFormat'
import { Empty } from '../components/Bits'
import SubjectPicker from '../components/SubjectPicker'
import QuestionDialog from '../components/QuestionDialog'
import { SourceBadge, SourceFilter } from '../components/QuestionSource'
import QuestionView from '../components/QuestionView'

// Examination → Question bank: the chapters of each subject's book (per class level, kept from
// year to year) and its questions (MCQ, true / false, fill in the blank, short, long), with answer
// keys and pictures. Teachers work on the subjects they teach; the exam office on all.
// URL: subject (subjectId-level), chapter, type.
export default function QuestionBankPage() {
  const { campusId, canWriteContent } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const subjectsQ = useFeeQuery(`${campusId}|content-subjects`, () => contentSubjectsService(campusId))
  const subjects = useMemo(() => subjectsQ.data?.subjects ?? [], [subjectsQ.data])
  const wanted = params.get('subject')
  const subject = subjects.find((s) => subjectKey(s) === wanted) ?? subjects[0] ?? null
  const set = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, String(v)); else next.delete(k) }
    setParams(next, { replace: true })
  }

  if (subjectsQ.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (subjectsQ.error) return <Alert variant="destructive"><AlertDescription>{subjectsQ.error}</AlertDescription></Alert>
  if (!subjects.length) return <Empty>No subjects to show. Teachers see the subjects they teach in the timetable.</Empty>

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SubjectPicker subjects={subjects} value={subject ? subjectKey(subject) : ''} onChange={(v) => set({ subject: v, chapter: null })} />
        <p className="text-xs text-muted-foreground">Chapters and questions are shared by both campuses and kept for next year.</p>
      </div>
      {subject && <Bank key={subjectKey(subject)} campusId={campusId} canWrite={canWriteContent} subject={subject} chapterParam={params.get('chapter')} typeParam={params.get('type')} set={set} />}
    </div>
  )
}

function Bank({ campusId, canWrite, subject, chapterParam, typeParam, set }) {
  const chaptersQ = useFeeQuery(`${campusId}|chapters|${subjectKey(subject)}`, () => chaptersService(campusId, { subjectId: subject.subjectId, level: subject.level }))
  const chapters = chaptersQ.data?.chapters ?? []
  const [difficulty, setDifficulty] = useState('all')
  const [source, setSource] = useState('all')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState(null)
  const params = {
    subjectId: subject.subjectId, level: subject.level, limit: 200,
    ...(chapterParam ? { chapterId: chapterParam } : {}),
    ...(typeParam ? { type: typeParam } : {}),
    ...(difficulty !== 'all' ? { difficulty } : {}),
    ...(source !== 'all' ? { source } : {}),
    ...(q ? { q } : {}),
  }
  const questionsQ = useFeeQuery(`${campusId}|qb|${JSON.stringify(params)}`, () => questionsService(campusId, params))
  const questions = questionsQ.data?.questions ?? []
  const counts = questionsQ.data?.counts ?? {}
  const reload = () => { questionsQ.reload(); chaptersQ.reload() }

  const remove = async (question) => {
    const result = await deleteQuestionService(campusId, question.id)
    if (!result.success) { toast.error(result.message); return }
    toast.success(result.data.switchedOff ? 'Used in a paper: switched off (papers keep their copy)' : 'Question deleted')
    reload()
  }

  return (
    <div className="grid gap-3 lg:grid-cols-[18rem_1fr]">
      <Chapters campusId={campusId} canWrite={canWrite} subject={subject} chapters={chapters} loading={chaptersQ.loading}
        selected={chapterParam} onSelect={(id) => set({ chapter: id })} onChanged={reload} />

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" size="xs" variant={!typeParam ? 'default' : 'outline'} onClick={() => set({ type: null })}>
            All ({Object.values(counts).reduce((a, b) => a + b, 0)})
          </Button>
          {QUESTION_TYPES.map((t) => (
            <Button key={t.value} type="button" size="xs" variant={typeParam === t.value ? 'default' : 'outline'} onClick={() => set({ type: t.value })}>
              {t.label} ({counts[t.value] ?? 0})
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); setQ(search.trim()) }}>
            <Input className="h-8 w-56" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search the question text" />
            <Button type="submit" size="icon-sm" variant="ghost"><Search className="size-3.5" /></Button>
          </form>
          <Select value={difficulty} onValueChange={setDifficulty}>
            <SelectTrigger className="h-8 w-32"><SelectValue>{(v) => (v === 'all' ? 'Any difficulty' : difficultyLabel(v))}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any difficulty</SelectItem>
              {DIFFICULTY.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <SourceFilter value={source} onChange={setSource} />
          {canWrite && <Button type="button" size="sm" className="ml-auto" onClick={() => setEditing({})}><Plus className="mr-1 size-3.5" />New question</Button>}
        </div>

        {questionsQ.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
        {questionsQ.error && <Alert variant="destructive"><AlertDescription>{questionsQ.error}</AlertDescription></Alert>}
        {questionsQ.data && !questions.length && <Empty>No questions here yet. Press “New question” to add one.</Empty>}
        <div className="space-y-2">
          {questions.map((question, i) => (
            <div key={question.id} className="flex gap-3 rounded-xl border border-border bg-card px-3 py-2.5">
              <span className="w-6 shrink-0 pt-0.5 text-right text-xs text-muted-foreground">{i + 1}.</span>
              <div className="min-w-0 flex-1 space-y-1">
                <QuestionView q={question} showAnswer />
                <p className="flex flex-wrap items-center gap-x-3 text-[11px] text-muted-foreground">
                  <SourceBadge q={question} />
                  <span className="font-medium">{typeLabel(question.type)}</span>
                  <span>{question.marks} mark(s)</span>
                  <span className={DIFFICULTY.find((d) => d.value === question.difficulty)?.className}>{difficultyLabel(question.difficulty)}</span>
                  {question.chapter && <span>Ch. {question.chapter.number}: {question.chapter.title}</span>}
                  {question.timesUsed > 0 && <span>used in {question.timesUsed} paper(s)</span>}
                  {question.createdBy && <span>by {question.createdBy}</span>}
                </p>
              </div>
              {question.canEdit && (
                <div className="flex shrink-0 flex-col gap-0.5">
                  <Button type="button" size="icon-sm" variant="ghost" title="Edit" onClick={() => setEditing(question)}><Pencil className="size-3.5" /></Button>
                  <Button type="button" size="icon-sm" variant="ghost" title="Delete" onClick={() => remove(question)}><Trash2 className="size-3.5" /></Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <QuestionDialog target={editing} campusId={campusId} subject={subject} chapters={chapters}
        defaultType={typeParam} defaultChapterId={chapterParam && chapterParam !== 'none' ? chapterParam : null}
        onClose={() => setEditing(null)} onSaved={reload} />
    </div>
  )
}

function Chapters({ campusId, canWrite, subject, chapters, loading, selected, onSelect, onChanged }) {
  const [adding, setAdding] = useState(false)
  const [editId, setEditId] = useState(null)
  const [editTitle, setEditTitle] = useState('')

  const rename = async (c) => {
    if (!editTitle.trim() || editTitle.trim() === c.title) { setEditId(null); return }
    const result = await updateChapterService(campusId, c.id, { title: editTitle.trim() })
    if (!result.success) { toast.error(result.message); return }
    setEditId(null)
    onChanged()
  }
  const remove = async (c) => {
    const result = await deleteChapterService(campusId, c.id)
    if (!result.success) { toast.error(result.message); return }
    toast.success(result.data.switchedOff ? 'In use: switched off (old questions keep it)' : 'Chapter deleted')
    if (String(c.id) === selected) onSelect(null)
    onChanged()
  }

  return (
    <div className="space-y-1 rounded-2xl border border-border bg-card p-2">
      <div className="flex items-center justify-between px-1">
        <p className="text-sm font-semibold">Chapters</p>
        {canWrite && <Button type="button" size="xs" variant="ghost" onClick={() => setAdding(true)}><Plus className="mr-1 size-3.5" />Add</Button>}
      </div>
      {loading && <Skeleton className="h-24 w-full" />}
      <button type="button" onClick={() => onSelect(null)}
        className={cn('block w-full rounded-lg px-2 py-1.5 text-left text-sm', !selected ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>
        All chapters
      </button>
      {chapters.map((c) => (
        <div key={c.id} className={cn('group flex items-center gap-1 rounded-lg px-2 py-1 text-sm', selected === String(c.id) ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>
          {editId === c.id ? (
            <>
              <Input className="h-7 flex-1 text-foreground" autoFocus value={editTitle} onChange={(e) => setEditTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') rename(c); if (e.key === 'Escape') setEditId(null) }} />
              <Button type="button" size="icon-sm" variant="ghost" onClick={() => rename(c)}><Check className="size-3.5" /></Button>
              <Button type="button" size="icon-sm" variant="ghost" onClick={() => setEditId(null)}><X className="size-3.5" /></Button>
            </>
          ) : (
            <>
              <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => onSelect(String(c.id))} title={c.title}>
                {c.number}. {c.title} <span className="text-xs opacity-60">({c.questions})</span>
              </button>
              {canWrite && <span className="hidden shrink-0 gap-0.5 group-hover:flex">
                <button type="button" title="Rename" onClick={() => { setEditId(c.id); setEditTitle(c.title) }}><Pencil className="size-3" /></button>
                <button type="button" title="Delete" onClick={() => remove(c)}><Trash2 className="size-3" /></button>
              </span>}
            </>
          )}
        </div>
      ))}
      <button type="button" onClick={() => onSelect('none')}
        className={cn('block w-full rounded-lg px-2 py-1.5 text-left text-sm text-muted-foreground', selected === 'none' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>
        Questions with no chapter
      </button>
      <AddChaptersDialog open={adding} onClose={() => setAdding(false)} campusId={campusId} subject={subject} onAdded={onChanged} />
    </div>
  )
}

function AddChaptersDialog({ open, onClose, campusId, subject, onAdded }) {
  const [text, setText] = useState('')
  const [saving, setSaving] = useState(false)
  const titles = text.split('\n').map((t) => t.replace(/^\s*(chapter|ch\.?|unit)?\s*\d+\s*[:.)-]?\s*/i, '').trim()).filter(Boolean)
  const save = async () => {
    setSaving(true)
    const result = await addChaptersService(campusId, { subjectId: subject.subjectId, level: subject.level, titles })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`${titles.length} chapter(s) added`)
    setText('')
    onClose()
    onAdded()
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add chapters · {subject.subject}</DialogTitle>
          <DialogDescription>One chapter per line, in book order (copy the book&apos;s contents page). Numbers like “Chapter 3:” are removed.</DialogDescription>
        </DialogHeader>
        <Textarea rows={8} dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={'Numbers up to 1000\nAddition and subtraction\nShapes'} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" disabled={saving || !titles.length} onClick={save}>{saving ? 'Adding…' : `Add ${titles.length || ''} chapter(s)`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
