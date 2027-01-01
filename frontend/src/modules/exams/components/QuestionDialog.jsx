import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { BookOpenCheck, ImagePlus, ListChecks, Plus, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import MathToolbar, { MathPreview } from '@/components/math/MathToolbar'
import { useMathFields } from '@/components/math/useMathFields'
import { createQuestionService, updateQuestionService } from '../services/examContent.service'
import { DIFFICULTY, OPTION_LETTERS, QUESTION_SOURCES, QUESTION_TYPES, difficultyLabel, typeLabel } from '../utils/contentFormat'

// Add / edit a question of the bank. A NEW question first asks what it is: SLO-based (a student
// learning outcome) or an exercise question (from the book); then the form, with the SLO / exercise
// it comes from (optional). MCQ: 2-6 options, tick the right one. True / False: choose
// the answer. Others: an answer key / model answer (printed on the answer key, never on the paper).
// An optional picture (diagram) goes to Cloudinary. Urdu text is fine (shown in the Urdu font).
export default function QuestionDialog({ target, campusId, subject, chapters, defaultType, defaultChapterId, onClose, onSaved }) {
  const isNew = target && !target.id
  const key = target ? (target.id ?? 'new') : null
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const fileRef = useRef(null)
  if (key !== null && formFor !== key) {
    setFormFor(key)
    // a section type such as 'objective' is not a question type: start an objective section with MCQ
    const type = target.type ?? (QUESTION_TYPES.some((t) => t.value === defaultType) ? defaultType : 'mcq')
    setForm({
      source: target.source ?? null, // null on a new question = not chosen yet (the first step)
      sourceRef: target.sourceRef ?? '',
      type,
      chapterId: target.chapterId ? String(target.chapterId) : defaultChapterId ? String(defaultChapterId) : 'none',
      text: target.text ?? '',
      options: type === 'matching' ? ['', '', '', ''] : target.options?.map((o) => o.text) ?? ['', '', '', ''],
      pairs: type === 'matching' && target.options ? target.options.map((o) => ({ left: o.left ?? '', right: o.right ?? '' })) : [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }],
      correctOption: target.correctOption ?? (type === 'true_false' ? 0 : 0),
      answer: target.answer ?? '',
      marks: String(target.marks ?? QUESTION_TYPES.find((t) => t.value === type)?.defaultMarks ?? 1),
      difficulty: target.difficulty ?? 'medium',
      image: null,
      imageUrl: target.imageUrl ?? null,
      removeImage: false,
    })
  }
  if (key === null && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)
  // Maths toolbar (√, fractions, powers, symbols): writes into the box clicked last
  const maths = useMathFields('text')
  if (!target || !form) return null
  const patchForm = (fn) => setForm((f) => ({ ...f, ...fn(f) }))
  const mathText = maths.field('text', (v) => patchForm(() => ({ text: v })))
  const mathAnswer = maths.field('answer', (v) => patchForm(() => ({ answer: v })))
  const mathOption = (i) => maths.field(`o${i}`, (v) => patchForm((f) => ({ options: f.options.map((x, j) => (j === i ? v : x)) })))
  const mathPair = (i, side) => maths.field(`p${i}${side}`, (v) => patchForm((f) => ({ pairs: f.pairs.map((p, j) => (j === i ? { ...p, [side]: v } : p)) })))

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const setType = (type) => set({
    type,
    marks: target.id ? form.marks : String(QUESTION_TYPES.find((t) => t.value === type)?.defaultMarks ?? 1),
    correctOption: type === 'true_false' ? 0 : form.correctOption,
  })
  const filled = form.options.map((o) => o.trim()).filter(Boolean)
  const problem = !form.text.trim() ? 'Write the question'
    : form.type === 'mcq' && filled.length < 2 ? 'Give at least two options'
      : form.type === 'mcq' && !form.options[form.correctOption]?.trim() ? 'Tick the correct option'
        : form.type === 'matching' && form.pairs.filter((x) => x.left.trim() && x.right.trim()).length < 2 ? 'Give at least two pairs'
          : !(Number(form.marks) > 0) ? 'Marks?' : null

  const submit = async (e) => {
    e.preventDefault()
    if (problem) return
    setSaving(true)
    // Options keep their order; empty ones are dropped and the correct index follows.
    const kept = form.options.map((t, i) => ({ t: t.trim(), i })).filter((o) => o.t)
    const correct = form.type === 'mcq' ? kept.findIndex((o) => o.i === form.correctOption) : form.correctOption
    const fd = new FormData()
    if (isNew) { fd.append('subjectId', String(subject.subjectId)); fd.append('level', String(subject.level)) }
    if (form.source) { fd.append('source', form.source); fd.append('sourceRef', form.sourceRef.trim()) }
    fd.append('type', form.type)
    fd.append('chapterId', form.chapterId === 'none' ? '' : form.chapterId)
    fd.append('text', form.text.trim())
    fd.append('marks', String(Number(form.marks)))
    fd.append('difficulty', form.difficulty)
    fd.append('answer', form.answer.trim())
    if (form.type === 'mcq') fd.append('options', JSON.stringify(kept.map((o) => ({ text: o.t }))))
    if (form.type === 'matching') fd.append('options', JSON.stringify(form.pairs.map((x) => ({ left: x.left.trim(), right: x.right.trim() })).filter((x) => x.left && x.right)))
    if (form.type === 'mcq' || form.type === 'true_false') fd.append('correctOption', String(correct))
    if (form.image) fd.append('image', form.image)
    if (form.removeImage && !form.image) fd.append('removeImage', 'true')
    const result = isNew ? await createQuestionService(campusId, fd) : await updateQuestionService(campusId, target.id, fd)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(isNew ? 'Question added to the bank' : 'Question saved')
    onSaved?.(result.data.question)
    onClose()
  }

  const preview = form.image ? URL.createObjectURL(form.image) : form.removeImage ? null : form.imageUrl

  // Step 1 of a new question: SLO-based or exercise?
  if (isNew && !form.source) {
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New question</DialogTitle>
            <DialogDescription>{subject?.subject} · class level {subject?.level}. First: what kind of question is it?</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {QUESTION_SOURCES.map((x) => {
              const Icon = x.value === 'slo' ? ListChecks : BookOpenCheck
              return (
                <button key={x.value} type="button" onClick={() => set({ source: x.value })}
                  className="flex flex-col items-start gap-1.5 rounded-xl border border-border bg-card p-4 text-left hover:border-primary hover:bg-primary/5">
                  <Icon className="size-6 text-primary" />
                  <span className="font-semibold">{x.label}</span>
                  <span className="text-xs text-muted-foreground">{x.hint}</span>
                </button>
              )
            })}
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }
  const sourceInfo = QUESTION_SOURCES.find((x) => x.value === form.source)

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{isNew ? 'New question' : 'Edit question'}</DialogTitle>
            <DialogDescription>{subject?.subject} · class level {subject?.level}. Papers already approved keep their own copy.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
            <div className="space-y-1.5">
              <Label>Question from</Label>
              <div className="flex rounded-lg border border-border p-0.5">
                {QUESTION_SOURCES.map((x) => (
                  <button key={x.value} type="button" aria-pressed={form.source === x.value} onClick={() => set({ source: x.value })}
                    className={cn('rounded-md px-3 py-1 text-sm', form.source === x.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
                    {x.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="q-ref">{sourceInfo ? sourceInfo.refLabel : 'SLO / exercise'} <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input id="q-ref" dir="auto" maxLength={200} value={form.sourceRef} onChange={(e) => set({ sourceRef: e.target.value })}
                placeholder={sourceInfo?.refPlaceholder ?? 'Choose SLO-based or Exercise first'} disabled={!form.source} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={setType}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => typeLabel(v)}</SelectValue></SelectTrigger>
                <SelectContent>{QUESTION_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.long}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Marks</Label>
              <Input type="number" min="0.25" step="any" value={form.marks} onChange={(e) => set({ marks: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Difficulty</Label>
              <Select value={form.difficulty} onValueChange={(v) => set({ difficulty: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => difficultyLabel(v)}</SelectValue></SelectTrigger>
                <SelectContent>{DIFFICULTY.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-4">
              <Label>Chapter</Label>
              <Select value={form.chapterId} onValueChange={(v) => set({ chapterId: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue>{(v) => (v === 'none' ? 'No chapter' : (() => { const c = chapters.find((x) => String(x.id) === v); return c ? `${c.number}. ${c.title}` : 'Chapter' })())}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No chapter</SelectItem>
                  {chapters.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.number}. {c.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-4">
              <Label htmlFor="q-text">Question</Label>
              <MathToolbar maths={maths} />
              <Textarea id="q-text" rows={3} dir="auto" value={form.text} maxLength={5000} autoFocus onChange={(e) => set({ text: e.target.value })}
                {...mathText}
                placeholder={form.type === 'fill_blank' ? 'Use ____ for the blank, e.g. The capital of Pakistan is ____.' : ''} />
              <MathPreview text={form.text} />
            </div>
          </div>

          {form.type === 'mcq' && (
            <div className="space-y-1.5">
              <Label>Options: click the letter of the correct one (it is circled on the answer key)</Label>
              {form.options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <button type="button" onClick={() => set({ correctOption: i })} title="Correct answer"
                    className={cn('flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                      form.correctOption === i ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-border text-muted-foreground')}>
                    {OPTION_LETTERS[i]}
                  </button>
                  <Input dir="auto" value={o} maxLength={500} {...mathOption(i)} onChange={(e) => set({ options: form.options.map((x, j) => (j === i ? e.target.value : x)) })} />
                  <Button type="button" size="icon-sm" variant="ghost" disabled={form.options.length <= 2}
                    onClick={() => set({ options: form.options.filter((_, j) => j !== i), correctOption: form.correctOption === i ? 0 : form.correctOption > i ? form.correctOption - 1 : form.correctOption })}>
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              ))}
              <MathPreview text={form.options.some((o) => o.includes('$')) ? form.options.map((o, i) => `(${OPTION_LETTERS[i]}) ${o}`).join('   ') : ''} />
              {form.options.length < 6 && (
                <Button type="button" size="xs" variant="ghost" onClick={() => set({ options: [...form.options, ''] })}><Plus className="mr-1 size-3.5" />Option</Button>
              )}
            </div>
          )}
          {form.type === 'matching' && (
            <div className="space-y-1.5">
              <Label>Pairs: column A and its match in column B (the paper shuffles column B)</Label>
              {form.pairs.map((x, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-5 text-right text-xs text-muted-foreground">{i + 1}.</span>
                  <Input dir="auto" value={x.left} maxLength={300} placeholder="Column A" {...mathPair(i, 'left')} onChange={(e) => set({ pairs: form.pairs.map((p, j) => (j === i ? { ...p, left: e.target.value } : p)) })} />
                  <span className="text-muted-foreground">↔</span>
                  <Input dir="auto" value={x.right} maxLength={300} placeholder="Column B" {...mathPair(i, 'right')} onChange={(e) => set({ pairs: form.pairs.map((p, j) => (j === i ? { ...p, right: e.target.value } : p)) })} />
                  <Button type="button" size="icon-sm" variant="ghost" disabled={form.pairs.length <= 2} onClick={() => set({ pairs: form.pairs.filter((_, j) => j !== i) })}><Trash2 className="size-3.5" /></Button>
                </div>
              ))}
              {form.pairs.length < 12 && <Button type="button" size="xs" variant="ghost" onClick={() => set({ pairs: [...form.pairs, { left: '', right: '' }] })}><Plus className="mr-1 size-3.5" />Pair</Button>}
            </div>
          )}
          {form.type === 'true_false' && (
            <div className="flex items-center gap-2">
              <Label>Correct answer</Label>
              {['True', 'False'].map((t, i) => (
                <Button key={t} type="button" size="sm" variant={form.correctOption === i ? 'default' : 'outline'} onClick={() => set({ correctOption: i })}>{t}</Button>
              ))}
            </div>
          )}
          {!['mcq', 'true_false', 'matching'].includes(form.type) && (
            <div className="space-y-1.5">
              <Label htmlFor="q-answer">{form.type === 'fill_blank' ? 'Answer' : 'Answer key / model answer (optional)'}</Label>
              <Textarea id="q-answer" rows={form.type === 'long' ? 4 : 2} dir="auto" value={form.answer} maxLength={5000} {...mathAnswer} onChange={(e) => set({ answer: e.target.value })} />
              <MathPreview text={form.answer} />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Picture (optional)</Label>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { if (f.size > 10 * 1024 * 1024) { toast.error('At most 10 MB'); return } set({ image: f, removeImage: false }) } }} />
            {preview ? (
              <div className="flex items-start gap-2">
                <img src={preview} alt="" className="max-h-32 rounded-lg border border-border" />
                <Button type="button" size="icon-sm" variant="ghost" title="Remove picture" onClick={() => set({ image: null, removeImage: true })}><X className="size-3.5" /></Button>
              </div>
            ) : (
              <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}><ImagePlus className="mr-1 size-3.5" />Add a picture</Button>
            )}
          </div>

          <DialogFooter>
            {problem && <p className="mr-auto text-xs text-muted-foreground">{problem}</p>}
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || Boolean(problem)}>{saving ? 'Saving…' : isNew ? 'Add question' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
