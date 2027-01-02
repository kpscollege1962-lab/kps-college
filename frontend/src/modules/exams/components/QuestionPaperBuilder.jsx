import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { ArrowDown, ArrowLeft, ArrowUp, Check, Files, FileKey, Library, Plus, Printer, Shuffle, Trash2, Undo2, Wand2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import {
  getQuestionPaperService, saveQuestionPaperService, submitQuestionPaperService, reviewQuestionPaperService,
  questionsService, chaptersService, suggestQuestionsService,
} from '../services/examContent.service'
import { DIFFICULTY, REVIEW_STATUS, SECTION_TYPES, difficultyLabel, fitsSection, paperTotal, sectionTotal, sectionTypeLabel, typeLabel } from '../utils/contentFormat'
import QuestionView from './QuestionView'
import QuestionDialog from './QuestionDialog'
import { SourceBadge, SourceFilter } from './QuestionSource'
import ReturnDialog from './ReturnDialog'
import { QuestionPaperPrint } from './ContentPrint'
import { AnswerPaperPages } from './AnswerPaperPrint'
import PaperCopiesDialog from './PaperCopiesDialog'
import SpaceEditor from './SpaceEditor'
import { layoutAnswerPaper } from '../utils/layoutAnswerPaper'
import { TEXT_SIZES, textSizeOf } from '../utils/answerSpace'

const toDraft = (qp) => ({
  setLabel: qp.setLabel,
  layout: qp.layout ?? 'together',
  textSize: qp.textSize ?? null,
  instructions: qp.instructions ?? '',
  sections: qp.sections.map((s) => ({
    key: s.key, title: s.title, instructions: s.instructions ?? '', type: s.type ?? '', attempt: s.attempt ? String(s.attempt) : '',
    questions: s.questions.map((q) => ({ ...q })),
  })),
})
const payload = (d) => ({
  setLabel: d.setLabel,
  layout: d.layout,
  textSize: d.textSize,
  instructions: d.instructions,
  sections: d.sections.map((s) => ({
    key: s.key, title: s.title, instructions: s.instructions, type: s.type || null, attempt: s.attempt ? Number(s.attempt) : null,
    questions: s.questions.map((q) => ({
      questionId: q.questionId, marks: Number(q.marks),
      ...(q.space ? { space: { kind: q.space.kind, rows: q.space.kind === 'none' ? 0 : Number(q.space.rows) || 1 } } : {}),
    })),
  })),
})
const sizeLabel = (v) => TEXT_SIZES.find((t) => t.value === v)?.label
const fromBank = (q) => ({ questionId: q.id, type: q.type, text: q.text, options: q.options, correctOption: q.correctOption, answer: q.answer, imageUrl: q.imageUrl, marks: q.marks })

// Paper making: build a question paper from the question bank. Sections (objective, short,
// long…), "attempt any N", marks per question, reorder; add from the bank, "Pick for me" (random,
// least used first, from the syllabus chapters) or write a new question. Save; Submit (the total
// must equal the date sheet's total marks); the exam office approves or sends back. Prints the
// paper and the answer key. A paper answered on the paper (step 74): room to write per question,
// bigger letters for small classes, and printed copies with serial numbers once it is approved.
export default function QuestionPaperBuilder({ qpId, onBack }) {
  const { campusId, printer, branding, can } = useOutletContext()
  const office = can('manage', 'ExamContent')
  const q = useFeeQuery(`${campusId}|qp|${qpId}`, () => getQuestionPaperService(campusId, qpId))
  const data = q.data
  const [draft, setDraft] = useState(null)
  const [draftFor, setDraftFor] = useState(null)
  if (data && draftFor !== data) { setDraftFor(data); setDraft(toDraft(data.questionPaper)) }
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState(null) // { sectionKey, mode: 'bank' | 'auto' }
  const [newFor, setNewFor] = useState(null) // section key
  const [returning, setReturning] = useState(false)
  const [copiesOpen, setCopiesOpen] = useState(false)
  const subject = data ? { subjectId: data.paper.subjectId, level: data.paper.level, subject: data.paper.subject } : null
  const chaptersQ = useFeeQuery(subject ? `${campusId}|chapters|${subject.subjectId}-${subject.level}` : null,
    () => chaptersService(campusId, { subjectId: subject.subjectId, level: subject.level }))
  const chapters = chaptersQ.data?.chapters ?? []

  const dirty = data && draft && JSON.stringify(payload(draft)) !== JSON.stringify(payload(toDraft(data.questionPaper)))
  const [savedAt, setSavedAt] = useState(null)
  // The draft saves itself 1.5 s after a change (while it can be edited and every mark is a number).
  // The typed draft stays as it is; only the "saved" version underneath is replaced.
  useEffect(() => {
    if (!data || !draft || !data.questionPaper.canEdit) return undefined
    const body = payload(draft)
    if (JSON.stringify(body) === JSON.stringify(payload(toDraft(data.questionPaper)))) return undefined
    if (body.sections.some((x) => x.questions.some((y) => !(y.marks > 0)))) return undefined
    const id = setTimeout(async () => {
      const r = await saveQuestionPaperService(campusId, qpId, body)
      if (r.success) { setDraftFor(r.data); q.setData(r.data); setSavedAt(new Date()) }
    }, 1500)
    return () => clearTimeout(id)
  }, [draft]) // eslint-disable-line react-hooks/exhaustive-deps
  // Warn before leaving the page with changes not saved yet.
  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  const total = draft ? paperTotal(draft.sections) : 0
  const usedIds = useMemo(() => new Set((draft?.sections ?? []).flatMap((s) => s.questions.map((x) => x.questionId))), [draft])

  if (q.loading) return <Skeleton className="h-80 w-full rounded-2xl" />
  if (q.error) return <div className="space-y-2"><Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft className="mr-1 size-3.5" />Back</Button><Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert></div>
  if (!data || !draft) return null
  const { questionPaper: qp, paper } = data
  const editable = qp.canEdit
  const meta = REVIEW_STATUS[qp.status]

  const setSection = (key, patch) => setDraft((d) => ({ ...d, sections: d.sections.map((s) => (s.key === key ? { ...s, ...patch } : s)) }))
  const moveSection = (i, dir) => setDraft((d) => {
    const s = [...d.sections]; const j = i + dir
    if (j < 0 || j >= s.length) return d
    ;[s[i], s[j]] = [s[j], s[i]]
    return { ...d, sections: s }
  })
  const setQuestion = (key, idx, patch) => setSection(key, { questions: draft.sections.find((s) => s.key === key).questions.map((x, i) => (i === idx ? { ...x, ...patch } : x)) })
  const moveQuestion = (key, idx, dir) => {
    const list = [...draft.sections.find((s) => s.key === key).questions]
    const j = idx + dir
    if (j < 0 || j >= list.length) return
    ;[list[idx], list[j]] = [list[j], list[idx]]
    setSection(key, { questions: list })
  }
  // Each question goes to the section of its kind (an MCQ / true-false / blank / matching to the
  // Objective section, short to Short, long to Long); the clicked section when none fits.
  const addQuestions = (key, items) => {
    const fresh = items.filter((x) => !usedIds.has(x.id)).map(fromBank)
    const clicked = draft.sections.find((x) => x.key === key)
    const targetOf = (q) => (fitsSection(clicked?.type, q.type) ? clicked : draft.sections.find((x) => x.type && fitsSection(x.type, q.type)) ?? clicked)
    const moved = fresh.filter((q) => targetOf(q)?.key !== key)
    setDraft((d) => ({
      ...d,
      sections: d.sections.map((sec) => ({ ...sec, questions: [...sec.questions, ...fresh.filter((q) => targetOf(q)?.key === sec.key)] })),
    }))
    if (moved.length) toast.info(`${moved.length} question(s) put in the section of their kind`)
    if (fresh.length < items.length) toast.info('Questions already on the paper were left out')
  }
  const addSection = () => setDraft((d) => ({
    ...d, sections: [...d.sections, { key: `s${Date.now()}`, title: `Section ${String.fromCharCode(65 + d.sections.length)}`, instructions: '', type: '', attempt: '', questions: [] }],
  }))

  const save = async () => {
    setBusy(true)
    const result = await saveQuestionPaperService(campusId, qpId, payload(draft))
    setBusy(false)
    if (!result.success) { toast.error(result.message); return false }
    toast.success('Paper saved')
    q.setData(result.data)
    setSavedAt(new Date())
    return true
  }
  const submit = async () => {
    if (dirty && !(await save())) return
    setBusy(true)
    const result = await submitQuestionPaperService(campusId, qpId)
    setBusy(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(result.data.questionPaper.status === 'approved' ? 'Paper approved' : 'Sent to the exam office')
    q.setData(result.data)
  }
  const review = async (approve, note) => {
    const result = await reviewQuestionPaperService(campusId, qpId, { approve, note })
    if (!result.success) { toast.error(result.message); return false }
    toast.success(approve ? 'Paper approved' : 'Sent back to the teacher')
    q.setData(result.data)
    return true
  }
  const onPaper = paper.answerOnPaper
  const print = async (answerKey) => {
    const now = { ...data, questionPaper: { ...qp, ...payload(draft), sections: draft.sections.map((s) => ({ ...s, attempt: s.attempt ? Number(s.attempt) : null })) } }
    if (!onPaper || answerKey) {
      printer.print(<QuestionPaperPrint data={now} titleUrl={branding.titleUrl} answerKey={answerKey} />, 'portrait')
      return
    }
    // a check copy without a serial number; the real copies come from "Copies"
    setBusy(true)
    try {
      const layout = await layoutAnswerPaper(now, branding.titleUrl)
      printer.print(<AnswerPaperPages data={now} layout={layout} serials={[null]} />, 'portrait')
    } catch { toast.error('The paper could not be laid out') }
    setBusy(false)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onBack}><ArrowLeft className="mr-1 size-3.5" />All papers</Button>
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold">
            {paper.subject} · <RichText text={classNameText(paper.className)} ordinal /> · Set {qp.setLabel}
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', meta.className)}>{meta.label}</span>
          </p>
          <p className={cn('text-xs', total === paper.totalMarks ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400')}>
            {total} of {paper.totalMarks} marks{total !== paper.totalMarks ? ` · ${total < paper.totalMarks ? `${Math.round((paper.totalMarks - total) * 100) / 100} to go` : `${Math.round((total - paper.totalMarks) * 100) / 100} too many`}` : ' · adds up'}
          </p>
        </div>
        <div className="ml-auto flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => print(false)}><Printer className="mr-1 size-3.5" />{onPaper ? 'Check copy' : 'Paper'}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => print(true)}><FileKey className="mr-1 size-3.5" />Answer key</Button>
          {onPaper && office && (
            <Button type="button" size="sm" disabled={qp.status !== 'approved'} onClick={() => setCopiesOpen(true)}
              title={qp.status !== 'approved' ? 'Approve the paper first' : 'Print the copies for the students, each with its own serial number'}>
              <Files className="mr-1 size-3.5" />Copies with serial numbers
            </Button>
          )}
          {qp.canReview && (
            <>
              <Button type="button" size="sm" onClick={() => review(true)}><Check className="mr-1 size-3.5" />Approve</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setReturning(true)}><Undo2 className="mr-1 size-3.5" />Send back</Button>
            </>
          )}
          {qp.status === 'approved' && office && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setReturning(true)}><Undo2 className="mr-1 size-3.5" />Back to draft</Button>
          )}
        </div>
      </div>

      {qp.returnNote && qp.status === 'draft' && <Alert><AlertDescription>Sent back by the exam office: {qp.returnNote}</AlertDescription></Alert>}
      {!editable && qp.status !== 'draft' && (
        <Alert><AlertDescription>{qp.status === 'approved' ? 'Approved: the paper is locked.' : 'With the exam office for approval.'}</AlertDescription></Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
        <div className="space-y-1">
          <Label>Set</Label>
          <Input value={draft.setLabel} maxLength={20} disabled={!editable} onChange={(e) => setDraft((d) => ({ ...d, setLabel: e.target.value }))} />
        </div>
        <div className="space-y-1">
          <Label>Instructions for students</Label>
          <Input dir="auto" value={draft.instructions} maxLength={2000} disabled={!editable} onChange={(e) => setDraft((d) => ({ ...d, instructions: e.target.value }))} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Switch checked={draft.layout === 'separate'} disabled={!editable} onCheckedChange={(v) => setDraft((d) => ({ ...d, layout: v ? 'separate' : 'together' }))} />
        Objective and subjective on separate pages
        {!onPaper && <span className="text-xs text-muted-foreground">(each page then has Name and Roll No. lines; on one paper they are not needed)</span>}
      </label>
      {onPaper && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <span className="font-medium">Answered on this paper</span>
          <span className="ml-auto text-muted-foreground">Letters</span>
          <Select value={draft.textSize ?? 'auto'} disabled={!editable} onValueChange={(v) => setDraft((d) => ({ ...d, textSize: v === 'auto' ? null : v }))}>
            <SelectTrigger className="h-8 w-52"><SelectValue>{(v) => (v === 'auto' ? `For the class: ${sizeLabel(textSizeOf(null, paper.level))}` : sizeLabel(v))}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">For the class: {sizeLabel(textSizeOf(null, paper.level))}</SelectItem>
              {TEXT_SIZES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}

      {draft.sections.map((s, si) => (
        <div key={s.key} className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/40 px-3 py-2">
            <Input className="h-8 w-64 font-semibold" value={s.title} maxLength={150} disabled={!editable} onChange={(e) => setSection(s.key, { title: e.target.value })} />
            <Select value={s.type || 'any'} disabled={!editable} onValueChange={(v) => setSection(s.key, { type: v === 'any' ? '' : v })}>
              <SelectTrigger className="h-8 w-56"><SelectValue>{(v) => (v === 'any' ? 'Any type' : sectionTypeLabel(v))}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any type</SelectItem>
                {SECTION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">Attempt any</span>
            <Input className="h-8 w-16" type="number" min="1" value={s.attempt} disabled={!editable} placeholder="all" onChange={(e) => setSection(s.key, { attempt: e.target.value })} />
            <span className="text-xs font-semibold">{sectionTotal({ ...s, attempt: Number(s.attempt) || null })} marks</span>
            {editable && (
              <div className="ml-auto flex gap-0.5">
                <Button type="button" size="icon-sm" variant="ghost" title="Move up" disabled={si === 0} onClick={() => moveSection(si, -1)}><ArrowUp className="size-3.5" /></Button>
                <Button type="button" size="icon-sm" variant="ghost" title="Move down" disabled={si === draft.sections.length - 1} onClick={() => moveSection(si, 1)}><ArrowDown className="size-3.5" /></Button>
                <Button type="button" size="icon-sm" variant="ghost" title="Remove section"
                  onClick={() => setDraft((d) => ({ ...d, sections: d.sections.filter((x) => x.key !== s.key) }))}><Trash2 className="size-3.5" /></Button>
              </div>
            )}
          </div>
          <div className="px-3 py-2">
            <Input className="mb-2 h-8" dir="auto" value={s.instructions} maxLength={500} disabled={!editable} placeholder="Section instructions (e.g. Encircle the correct answer)" onChange={(e) => setSection(s.key, { instructions: e.target.value })} />
            {s.questions.length === 0 && <p className="py-3 text-center text-sm text-muted-foreground">No questions yet.</p>}
            <ol className="divide-y divide-border">
              {s.questions.map((x, qi) => (
                <li key={`${x.questionId}-${qi}`} className="flex items-start gap-2 py-2">
                  <span className="w-6 shrink-0 pt-0.5 text-right text-xs text-muted-foreground">{qi + 1}.</span>
                  <div className="min-w-0 flex-1">
                    <QuestionView q={x} showAnswer compact />
                    {onPaper && <SpaceEditor question={x} paper={paper} value={x.space ?? null} disabled={!editable} onChange={(space) => setQuestion(s.key, qi, { space })} />}
                  </div>
                  <Input className="h-7 w-16 shrink-0" type="number" min="0.25" step="any" value={x.marks} disabled={!editable}
                    onChange={(e) => setQuestion(s.key, qi, { marks: e.target.value })} title="Marks" />
                  {editable && (
                    <div className="flex shrink-0">
                      <Button type="button" size="icon-sm" variant="ghost" disabled={qi === 0} onClick={() => moveQuestion(s.key, qi, -1)}><ArrowUp className="size-3.5" /></Button>
                      <Button type="button" size="icon-sm" variant="ghost" disabled={qi === s.questions.length - 1} onClick={() => moveQuestion(s.key, qi, 1)}><ArrowDown className="size-3.5" /></Button>
                      <Button type="button" size="icon-sm" variant="ghost" onClick={() => setSection(s.key, { questions: s.questions.filter((_, i) => i !== qi) })}><Trash2 className="size-3.5" /></Button>
                    </div>
                  )}
                </li>
              ))}
            </ol>
            {editable && (
              <div className="mt-1 flex flex-wrap gap-1">
                <Button type="button" size="xs" variant="outline" onClick={() => setPicker({ sectionKey: s.key, mode: 'bank' })}><Library className="mr-1 size-3.5" />Add from bank</Button>
                <Button type="button" size="xs" variant="outline" onClick={() => setPicker({ sectionKey: s.key, mode: 'auto' })}><Wand2 className="mr-1 size-3.5" />Pick for me</Button>
                <Button type="button" size="xs" variant="ghost" onClick={() => setNewFor(s.key)}><Plus className="mr-1 size-3.5" />New question</Button>
              </div>
            )}
          </div>
        </div>
      ))}

      {editable && (
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={addSection}><Plus className="mr-1 size-3.5" />Section</Button>
          <div className="ml-auto flex gap-2">
            <span className="self-center text-xs text-muted-foreground">
              {dirty
                ? (draft.sections.some((x) => x.questions.some((y) => !(Number(y.marks) > 0))) ? 'Fill in the marks of every question to save' : 'Saving…')
                : savedAt ? `Saved ${savedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'All changes saved'}
            </span>
            <Button type="button" size="sm" variant="outline" disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button>
            {qp.status === 'draft' && (
              <Button type="button" size="sm" disabled={busy || total !== paper.totalMarks || !usedIds.size} onClick={submit}
                title={total !== paper.totalMarks ? `The paper must add up to ${paper.totalMarks} marks` : ''}>
                {office ? 'Save & approve' : 'Submit for approval'}
              </Button>
            )}
          </div>
        </div>
      )}

      {copiesOpen && (
        <PaperCopiesDialog campusId={campusId} qpId={qpId} data={data} titleUrl={branding.titleUrl} printer={printer} onClose={() => setCopiesOpen(false)} />
      )}
      {picker && (
        <BankPicker campusId={campusId} qpId={qpId} subject={subject} chapters={chapters} syllabusChapterIds={data.syllabusChapterIds}
          section={draft.sections.find((s) => s.key === picker.sectionKey)} mode={picker.mode} usedIds={usedIds}
          onClose={() => setPicker(null)} onAdd={(items) => { addQuestions(picker.sectionKey, items); setPicker(null) }} />
      )}
      <QuestionDialog target={newFor ? {} : null} campusId={campusId} subject={subject} chapters={chapters}
        defaultType={(() => { const t = draft.sections.find((s) => s.key === newFor)?.type; return t === 'objective' ? 'mcq' : t || undefined })()}
        onClose={() => setNewFor(null)} onSaved={(question) => { if (newFor && question) addQuestions(newFor, [question]) }} />
      <ReturnDialog target={returning ? qp : null} title="Send the paper back?" onClose={() => setReturning(false)} onReturn={(note) => review(false, note)} />
    </div>
  )
}

// Add from the bank (tick questions), or "Pick for me" (random from the syllabus chapters,
// least used first).
function BankPicker({ campusId, qpId, subject, chapters, syllabusChapterIds, section, mode, usedIds, onClose, onAdd }) {
  const [onlySyllabus, setOnlySyllabus] = useState(syllabusChapterIds.length > 0)
  const [type, setType] = useState(section.type || 'all')
  const [difficulty, setDifficulty] = useState('all')
  const [source, setSource] = useState('all')
  const [count, setCount] = useState('5')
  const [picked, setPicked] = useState([])
  const [suggested, setSuggested] = useState(null)
  const [busy, setBusy] = useState(false)
  const params = { subjectId: subject.subjectId, level: subject.level, limit: 200, ...(type !== 'all' ? { type } : {}), ...(difficulty !== 'all' ? { difficulty } : {}), ...(source !== 'all' ? { source } : {}) }
  const bank = useFeeQuery(mode === 'bank' ? `${campusId}|qb|${JSON.stringify(params)}` : null, () => questionsService(campusId, params))
  const list = (bank.data?.questions ?? []).filter((x) => !usedIds.has(x.id) && (!onlySyllabus || syllabusChapterIds.includes(x.chapterId)))
  const chapterName = (id) => chapters.find((c) => c.id === id)

  const suggest = async () => {
    setBusy(true)
    const result = await suggestQuestionsService(campusId, qpId, {
      type: type !== 'all' ? type : undefined, count: Number(count) || 5, difficulty: difficulty !== 'all' ? difficulty : undefined,
      source: source !== 'all' ? source : undefined,
      chapterIds: onlySyllabus ? syllabusChapterIds : [], excludeIds: [...usedIds],
    })
    setBusy(false)
    if (!result.success) { toast.error(result.message); return }
    setSuggested(result.data)
  }

  const rows = mode === 'bank' ? list : suggested?.questions ?? []
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{mode === 'bank' ? 'Add from the question bank' : 'Pick questions for me'} · {section.title}</DialogTitle>
          <DialogDescription>{subject.subject}. Questions already on the paper are not shown.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="h-8 w-56"><SelectValue>{(v) => (v === 'all' ? 'Any type' : sectionTypeLabel(v))}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any type</SelectItem>
              {SECTION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={difficulty} onValueChange={setDifficulty}>
            <SelectTrigger className="h-8 w-32"><SelectValue>{(v) => (v === 'all' ? 'Any difficulty' : difficultyLabel(v))}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any difficulty</SelectItem>
              {DIFFICULTY.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <SourceFilter value={source} onChange={setSource} />
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={onlySyllabus} disabled={!syllabusChapterIds.length} onCheckedChange={setOnlySyllabus} />
            Only syllabus chapters{!syllabusChapterIds.length ? ' (no syllabus yet)' : ''}
          </label>
          {mode === 'auto' && (
            <>
              <Input className="h-8 w-16" type="number" min="1" max="50" value={count} onChange={(e) => setCount(e.target.value)} />
              <Button type="button" size="sm" disabled={busy} onClick={suggest}><Shuffle className="mr-1 size-3.5" />{suggested ? 'Pick again' : 'Pick'}</Button>
            </>
          )}
        </div>
        {mode === 'auto' && suggested && <p className="text-xs text-muted-foreground">{suggested.available} question(s) match; picked {suggested.questions.length}.</p>}
        {mode === 'bank' && bank.loading && <Skeleton className="h-40 w-full" />}
        {mode === 'bank' && bank.data && !list.length && <p className="py-6 text-center text-sm text-muted-foreground">No questions match. Add some in the Question bank.</p>}
        <div className="divide-y divide-border rounded-xl border border-border">
          {rows.map((x) => (
            <label key={x.id} className="flex cursor-pointer items-start gap-2 px-3 py-2">
              {mode === 'bank' && <Checkbox className="mt-0.5" checked={picked.includes(x.id)} onCheckedChange={() => setPicked((p) => (p.includes(x.id) ? p.filter((i) => i !== x.id) : [...p, x.id]))} />}
              <div className="min-w-0 flex-1">
                <QuestionView q={x} compact />
                <p className="flex flex-wrap items-center gap-x-1 text-[11px] text-muted-foreground">
                  <SourceBadge q={x} />
                  {typeLabel(x.type)} · {x.marks} mark(s) · {difficultyLabel(x.difficulty)}
                  {x.chapterId && chapterName(x.chapterId) ? ` · Ch. ${chapterName(x.chapterId).number}` : ''}
                  {x.timesUsed ? ` · used ${x.timesUsed}×` : ''}
                </p>
              </div>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          {mode === 'bank'
            ? <Button type="button" disabled={!picked.length} onClick={() => onAdd(list.filter((x) => picked.includes(x.id)))}>Add {picked.length || ''} question(s)</Button>
            : <Button type="button" disabled={!suggested?.questions.length} onClick={() => onAdd(suggested.questions)}>Add these {suggested?.questions.length || ''}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
