import { useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Minus, Plus, RotateCcw, Save } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { savePaperTeachersService, saveSubjectPapersService, subjectPapersService } from '../services/examExtras.service'
import { Empty, FieldLabel } from '../components/Bits'

const MAX_PAPERS = 8
const papersText = (n) => `${n} paper${n === 1 ? '' : 's'}`

// Examination → Subject papers (step 39). Pick a class level, then a timetable subject: how many
// papers it has in that level (English in 3rd = English Textbook, English Grammar, English Oral;
// school-wide, both campuses) and who enters each paper's marks in each section of this campus:
// the subject's own timetable teacher (default), the exam office, or a teacher named here. The
// date sheet offers each class exactly these papers. URL: `level`, `subject` (s<id> = a timetable
// subject, o<id> = another paper on the date sheet, e.g. General Viva).
export default function SubjectPapersPage() {
  const { campusId, sessionId } = useOutletContext()
  const [params, setParams] = useSearchParams()
  const q = useFeeQuery(campusId && sessionId ? `${campusId}|subject-papers|${sessionId}` : null, () => subjectPapersService(campusId, { sessionId }))
  const data = q.data
  const levels = data?.levels ?? []
  const lv = levels.find((l) => String(l.level) === params.get('level')) ?? levels[0]
  const set = (patch) => {
    const n = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) { if (v == null) n.delete(k); else n.set(k, String(v)) }
    setParams(n)
  }

  const pick = params.get('subject') ?? ''
  const others = lv?.others ?? []
  const subjects = lv?.subjects ?? []
  const subject = (() => {
    if (!lv || !data) return null
    if (pick.startsWith('o')) {
      const o = others.find((x) => `o${x.id}` === pick)
      return o ? { id: o.id, name: o.name, other: true, papers: [{ id: o.id, name: o.name, self: true }] } : null
    }
    const id = Number(pick.slice(1))
    const own = subjects.find((s) => s.id === id)
    if (own) return own
    const any = data.subjects.find((s) => s.id === id)
    return any ? { id: any.id, name: any.name, taught: false, own: false, papers: [{ id: any.id, name: any.name, self: true }] } : null
  })()
  const addable = (data?.subjects ?? []).filter((s) => !subjects.some((x) => x.id === s.id))

  if (!campusId || !sessionId) return null
  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  if (!levels.length) return <Empty>No classes at this campus in this session yet.</Empty>

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-sm font-semibold">Subject papers</p>
        <p className="text-xs text-muted-foreground">
          How many papers each subject has in a class (English in 3rd: Textbook, Grammar, Oral…) and who enters each paper's
          marks. The papers are the same at both campuses; the teachers are set per campus and section. The date sheet offers
          each class these papers. Subjects themselves are added on the <Link to="/portal/subjects" className="text-primary hover:underline">Subjects page</Link>.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {levels.map((l) => {
            const on = l.level === lv.level
            const split = l.subjects.filter((s) => s.papers.length > 1).length
            return (
              <button key={l.level} type="button" onClick={() => set({ level: l.level, subject: null })}
                className={cn('rounded-full border px-3 py-1 text-sm', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted')}>
                {[...new Set(l.classes.map((c) => c.name))].join(' / ')}
                {split > 0 && <span className={cn('ml-1 text-xs', on ? 'opacity-80' : 'text-muted-foreground')}>· {split} split</span>}
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[17rem_1fr]">
        <div className="space-y-3">
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <p className="border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground">Subjects taught in this class</p>
            {subjects.length === 0 && <p className="px-3 py-4 text-xs text-muted-foreground">No subject in the timetable of this class yet.</p>}
            {subjects.map((s) => (
              <button key={s.id} type="button" onClick={() => set({ subject: `s${s.id}` })}
                className={cn('flex w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-muted',
                  pick === `s${s.id}` && 'bg-primary/10 font-medium')}>
                <span className="min-w-0">
                  <span className="block truncate">{s.name}</span>
                  {s.papers.length > 1 && <span className="block truncate text-[11px] text-muted-foreground">{s.papers.map((p) => p.name).join(' · ')}</span>}
                  {!s.taught && <span className="block text-[11px] text-amber-700 dark:text-amber-400">not in this campus's timetable</span>}
                </span>
                <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[11px]', s.papers.length > 1 ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground')}>
                  {papersText(s.papers.length)}
                </span>
              </button>
            ))}
          </div>
          {addable.length > 0 && data.canEditPapers && (
            <Select value="" onValueChange={(v) => set({ subject: `s${v}` })}>
              <SelectTrigger className="h-8 w-full"><SelectValue>{() => '+ Another subject'}</SelectValue></SelectTrigger>
              <SelectContent>{addable.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {others.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <p className="border-b border-border px-3 py-2 text-xs font-medium text-muted-foreground">Other papers on the date sheet</p>
              {others.map((o) => (
                <button key={o.id} type="button" onClick={() => set({ subject: `o${o.id}` })}
                  className={cn('block w-full border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-muted', pick === `o${o.id}` && 'bg-primary/10 font-medium')}>
                  {o.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {!subject ? (
          <Empty className="py-16">Choose a subject on the left.</Empty>
        ) : (
          <div key={`${lv.level}-${pick}`} className="space-y-4">
            {!subject.other && (
              <PapersEditor campusId={campusId} level={lv} subject={subject} data={data} onSaved={q.reload} />
            )}
            <MarksBy key={subject.papers.map((p) => p.id).join('-')} campusId={campusId} sessionId={sessionId} level={lv} subject={subject} data={data} onSaved={q.reload} />
          </div>
        )}
      </div>
    </div>
  )
}

// How many papers + their names (school-wide for the level).
function PapersEditor({ campusId, level, subject, data, onSaved }) {
  const start = subject.papers.map((p) => p.name)
  const [names, setNames] = useState(start)
  const [saving, setSaving] = useState(false)
  const canEdit = data.canEditPapers
  const dirty = JSON.stringify(names.map((n) => n.trim())) !== JSON.stringify(start)
  const setCount = (n) => {
    const count = Math.max(1, Math.min(MAX_PAPERS, Number(n) || 1))
    setNames((cur) => (count <= cur.length ? cur.slice(0, count) : [...cur, ...Array(count - cur.length).fill('')]))
  }
  const suggestions = data.examPapers.filter((p) => p.ofId == null || p.ofId === subject.id).map((p) => p.name)
  const listId = `paper-names-${subject.id}`
  const blank = names.some((n) => n.trim().length < 2)
  const classes = [...new Set(level.classes.map((c) => c.name))].join(' / ')

  const save = async () => {
    setSaving(true)
    const r = await saveSubjectPapersService(campusId, subject.id, level.level, { names: names.map((n) => n.trim()) })
    setSaving(false)
    if (!r.success) return toast.error(r.message)
    toast.success(r.data.papers.length > 1 ? `${subject.name}: ${papersText(r.data.papers.length)} in ${classes}` : `${subject.name}: one paper in ${classes}`)
    onSaved()
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">Papers of {subject.name} in <RichText text={classes} ordinal /></p>
      <p className="mb-3 text-xs text-muted-foreground">The same at both campuses. One paper = the subject itself.</p>
      <div className="flex items-center gap-2">
        <FieldLabel>How many papers?</FieldLabel>
        <Button type="button" size="icon-sm" variant="outline" disabled={!canEdit || names.length <= 1} onClick={() => setCount(names.length - 1)}><Minus className="size-3.5" /></Button>
        <Input type="number" min={1} max={MAX_PAPERS} className="h-8 w-16 text-center" value={names.length} disabled={!canEdit} onChange={(e) => setCount(e.target.value)} />
        <Button type="button" size="icon-sm" variant="outline" disabled={!canEdit || names.length >= MAX_PAPERS} onClick={() => setCount(names.length + 1)}><Plus className="size-3.5" /></Button>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {names.map((n, i) => (
          <div key={i} className="space-y-1">
            <FieldLabel>Paper {i + 1}</FieldLabel>
            <Input value={n} list={listId} disabled={!canEdit} maxLength={100}
              placeholder={i === 0 ? subject.name : `e.g. ${subject.name} ${['Grammar', 'Oral', 'Practical', 'Writing'][(i - 1) % 4]}`}
              onChange={(e) => setNames((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))} />
          </div>
        ))}
      </div>
      <datalist id={listId}>{[subject.name, ...suggestions].map((s) => <option key={s} value={s} />)}</datalist>
      {canEdit ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" disabled={!dirty || blank || saving} onClick={save}><Save className="mr-1 size-3.5" />{saving ? 'Saving…' : 'Save papers'}</Button>
          {dirty && <Button type="button" size="sm" variant="ghost" onClick={() => setNames(start)}><RotateCcw className="mr-1 size-3.5" />Undo</Button>}
          {blank && <span className="text-xs text-amber-700 dark:text-amber-400">Type the name of each paper.</span>}
          {dirty && !blank && <span className="text-xs text-muted-foreground">Save, then choose who enters the marks below.</span>}
        </div>
      ) : <p className="mt-3 text-xs text-muted-foreground">Only the exam office and the admins change the papers.</p>}
    </div>
  )
}

const cellKey = (sectionId, paperId) => `${sectionId}-${paperId}`
const valueOf = (row) => (!row ? 'teacher' : row.staffId == null ? 'office' : `staff:${row.staffId}`)
const asItem = (sectionId, subjectId, v) => (v.startsWith('staff:')
  ? { sectionId, subjectId, mode: 'staff', staffId: Number(v.slice(6)) }
  : { sectionId, subjectId, mode: v })

// One choice of who enters a paper's marks (a section, or every section when sectionId is missing).
function Choice({ data, label, disabled, value, onChange, sectionId, paper, allLabel }) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger className="h-8 w-full min-w-44 text-left">
        <SelectValue>{() => (allLabel ?? label(value, sectionId, paper))}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="teacher">{sectionId ? label('teacher', sectionId, paper) : 'Subject teacher of each section (timetable)'}</SelectItem>
        <SelectItem value="office">Exam office</SelectItem>
        {data.staff.map((s) => <SelectItem key={s.id} value={`staff:${s.id}`}>{s.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

// Who enters each paper's marks in each section of this campus.
function MarksBy({ campusId, sessionId, level, subject, data, onSaved }) {
  const sections = level.classes.flatMap((c) => c.sections.map((s) => ({ id: s.id, label: classLabelText(c.name, s.name) })))
  const papers = subject.papers
  const start = {}
  for (const s of sections) for (const p of papers) {
    start[cellKey(s.id, p.id)] = valueOf(data.appointed.find((a) => a.sectionId === s.id && a.subjectId === p.id))
  }
  const [draft, setDraft] = useState(start)
  const [saving, setSaving] = useState(false)
  const canAppoint = data.canAppoint
  const changed = Object.keys(draft).filter((k) => draft[k] !== start[k])
  const staffName = new Map(data.staff.map((s) => [s.id, s.name]))

  // the subject's own timetable teacher(s) of the section (a paper of English → English's teacher)
  const timetableOf = (sectionId, paper) => data.timetableTeachers[`${sectionId}-${subject.other ? paper.id : subject.id}`] ?? []
  const label = (v, sectionId, paper) => {
    if (v === 'office') return 'Exam office'
    if (v.startsWith('staff:')) return staffName.get(Number(v.slice(6))) ?? 'A teacher (no longer here)'
    const t = timetableOf(sectionId, paper)
    return t.length ? `${t.map((x) => x.name).join(', ')} (timetable)` : 'Exam office (no timetable teacher)'
  }

  const save = async () => {
    setSaving(true)
    const items = changed.map((k) => { const [sec, paper] = k.split('-').map(Number); return asItem(sec, paper, draft[k]) })
    const r = await savePaperTeachersService(campusId, { sessionId, items })
    setSaving(false)
    if (!r.success) return toast.error(r.message)
    toast.success('Saved: they enter the marks of these papers in the award lists')
    onSaved()
  }

  if (!sections.length) return <Empty>This class has no sections at this campus.</Empty>

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm font-semibold">Who enters the marks (this campus)</p>
      <p className="mb-3 text-xs text-muted-foreground">
        By default the subject's own teacher of each section (from the timetable). Choose the exam office or another teacher
        where someone else enters them: that teacher then gets the paper's award list, paper upload and course articulation.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-3">Paper</th>
              {sections.length > 1 && canAppoint && <th className="px-2 py-1.5">All sections</th>}
              {sections.map((s) => <th key={s.id} className="px-2 py-1.5"><RichText text={s.label} ordinal /></th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {papers.map((p) => {
              const vals = sections.map((s) => draft[cellKey(s.id, p.id)])
              const same = vals.every((v) => v === vals[0]) ? vals[0] : ''
              return (
                <tr key={p.id}>
                  <td className="py-2 pr-3 font-medium">{p.name}</td>
                  {sections.length > 1 && canAppoint && (
                    <td className="px-2 py-2">
                      <Choice data={data} label={label} disabled={!canAppoint || saving} value={same} allLabel={same ? undefined : 'Different per section'} paper={p}
                        onChange={(v) => setDraft((d) => ({ ...d, ...Object.fromEntries(sections.map((s) => [cellKey(s.id, p.id), v])) }))} />
                    </td>
                  )}
                  {sections.map((s) => {
                    const k = cellKey(s.id, p.id)
                    return (
                      <td key={s.id} className={cn('px-2 py-2', draft[k] !== start[k] && 'bg-primary/5')}>
                        {canAppoint
                          ? <Choice data={data} label={label} disabled={!canAppoint || saving} value={draft[k]} sectionId={s.id} paper={p} onChange={(v) => setDraft((d) => ({ ...d, [k]: v }))} />
                          : <span className="text-xs">{label(draft[k], s.id, p)}</span>}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {canAppoint && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" disabled={!changed.length || saving} onClick={save}><Save className="mr-1 size-3.5" />{saving ? 'Saving…' : `Save${changed.length ? ` (${changed.length})` : ''}`}</Button>
          {changed.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(start)}><RotateCcw className="mr-1 size-3.5" />Undo</Button>}
          <span className="text-xs text-muted-foreground">Set for this session; only teachers working at this campus can be chosen.</span>
        </div>
      )}
    </div>
  )
}
