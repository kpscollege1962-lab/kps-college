import { useState } from 'react'
import { toast } from 'sonner'
import {
  ArrowDown, ArrowLeft, ArrowUp, BookPlus, CalendarRange, Check, CheckCircle2, Plus, Printer, Send, Trash2, Undo2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import {
  saveSyllabusService, approveSyllabusService, sendBackSyllabusService, syllabusDoneService,
} from '../services/lecture.service'
import { shortDate } from '../utils/lectureFormat'
import {
  STATE, STATUS, monthEnd, monthStart, periodText, sessionMonths, toMonth,
} from '../utils/syllabusFormat'

const TYPED = 'typed'
let seq = 0
const newKey = () => `n${(seq += 1)}`
const rowsOf = (plan) => (plan?.items ?? []).map((i) => ({
  key: `i${i.id}`, id: i.id, courseChapterId: i.courseChapterId, title: i.title, details: i.details ?? '',
  startMonth: toMonth(i.startDate), endMonth: toMonth(i.endDate),
}))
const bodyOf = (rows) => rows.map((r) => ({
  id: r.id ?? undefined, courseChapterId: r.courseChapterId || null, title: r.title.trim(), details: r.details.trim() || null,
  startDate: monthStart(r.startMonth), endDate: monthEnd(r.endMonth || r.startMonth),
}))
const same = (a, b) => JSON.stringify(bodyOf(a)) === JSON.stringify(bodyOf(b))

// Lecture → Syllabus → one class + subject: write the yearly plan (book chapters or typed topics,
// month from / to), submit it, the office approves; tick chapters done; see taught lectures.
export default function SyllabusEditor({ campusId, data, onChanged, onBack, onPrint }) {
  const { plan, bookChapters, canEdit, canTick, canApprove } = data
  const [rows, setRows] = useState(() => rowsOf(plan))
  const [rowsFor, setRowsFor] = useState(plan?.updatedAt ?? null)
  if ((plan?.updatedAt ?? null) !== rowsFor) { setRowsFor(plan?.updatedAt ?? null); setRows(rowsOf(plan)) }
  const [busy, setBusy] = useState(false)
  const [sendBack, setSendBack] = useState(null) // note text while the dialog is open

  const months = sessionMonths(data.session)
  const dirty = !same(rows, rowsOf(plan))
  const status = plan?.status ?? 'draft'
  const progress = new Map((plan?.items ?? []).map((i) => [i.id, i]))
  const usedBook = new Set(rows.map((r) => r.courseChapterId).filter(Boolean))
  const missingBook = bookChapters.filter((c) => !usedBook.has(c.id))

  const set = (key, patch) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const move = (i, d) => setRows((all) => {
    const j = i + d
    if (j < 0 || j >= all.length) return all
    const next = [...all];
    [next[i], next[j]] = [next[j], next[i]]
    return next
  })
  const addTopic = () => setRows((all) => [...all, { key: newKey(), id: null, courseChapterId: null, title: '', details: '', startMonth: '', endMonth: '' }])
  const addBook = () => setRows((all) => [...all, ...missingBook.map((c) => ({
    key: newKey(), id: null, courseChapterId: c.id, title: `${c.number}. ${c.title}`, details: '', startMonth: '', endMonth: '',
  }))])
  // share the session's months out evenly over the rows, in order
  const spread = () => setRows((all) => {
    if (!all.length) return all
    const n = all.length
    const m = months.length
    return all.map((r, i) => {
      const a = Math.floor((i * m) / n)
      const b = Math.max(a, Math.floor(((i + 1) * m) / n) - 1)
      return { ...r, startMonth: months[a], endMonth: months[Math.min(b, m - 1)] }
    })
  })

  const save = async ({ submit = false, approve = false } = {}) => {
    const bad = rows.findIndex((r) => !r.title.trim())
    if (bad >= 0) { toast.error(`Row ${bad + 1}: write the chapter / topic`); return }
    const order = rows.findIndex((r) => r.startMonth && r.endMonth && r.endMonth < r.startMonth)
    if (order >= 0) { toast.error(`Row ${order + 1}: "to" month is before "from"`); return }
    setBusy(true)
    const r = await saveSyllabusService(campusId, data.classGroup.id, data.subject.id, { items: bodyOf(rows), submit, approve })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(r.message || 'Saved')
    onChanged(r.data)
  }
  const approve = async () => {
    setBusy(true)
    const r = await approveSyllabusService(campusId, plan.id)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Approved')
    onChanged(r.data)
  }
  const doSendBack = async () => {
    setBusy(true)
    const r = await sendBackSyllabusService(campusId, plan.id, sendBack)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Sent back to the teacher')
    setSendBack(null)
    onChanged(r.data)
  }
  const tick = async (item, done) => {
    if (dirty) { toast.error('Save your changes first'); return }
    const r = await syllabusDoneService(campusId, item.id, { done })
    if (!r.success) { toast.error(r.message); return }
    onChanged(r.data)
  }

  const summary = plan?.summary
  return (
    <div className="space-y-3">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <Button size="icon-sm" variant="ghost" title="All syllabi" onClick={onBack}><ArrowLeft className="size-4" /></Button>
          <div className="min-w-0">
            <h2 className="text-lg font-bold">
              <RichText text={classNameText(data.classGroup.name)} ordinal /> · {data.subject.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              {data.teachers.map((t) => t.name).join(', ') || 'No teacher in the timetable'}{data.session?.name ? ` · ${data.session.name}` : ''}
            </p>
          </div>
          <span className={cn('mt-1 rounded-full px-2 py-0.5 text-xs font-medium', STATUS[status].cls)}>{plan ? STATUS[status].label : 'Not written yet'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {plan && <Button variant="outline" size="sm" onClick={onPrint}><Printer className="size-4" /> Print</Button>}
          {canApprove && plan && status !== 'draft' && !dirty && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setSendBack(plan.officeNote ?? '')}><Undo2 className="size-4" /> Send back</Button>
          )}
          {canApprove && plan && status === 'submitted' && !dirty && (
            <Button size="sm" disabled={busy} onClick={approve}><CheckCircle2 className="size-4" /> Approve</Button>
          )}
        </div>
      </div>

      {plan?.officeNote && status === 'draft' && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <b>Sent back by the office:</b> {plan.officeNote}
        </p>
      )}
      {status === 'approved' && !canEdit && (
        <p className="text-xs text-muted-foreground">Approved{plan.approvedBy ? ` by ${plan.approvedBy}` : ''}{plan.approvedAt ? ` on ${shortDate(plan.approvedAt)}` : ''}. Tick chapters as you finish them; only the office can change the plan now.</p>
      )}

      {summary && summary.total > 0 && <ProgressBar summary={summary} />}

      {/* editing tools */}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2">
          <Button size="sm" variant="outline" disabled={!missingBook.length} onClick={addBook} title={bookChapters.length ? '' : 'No book chapters are written for this subject and class yet (Examination → Course articulation → chapters)'}>
            <BookPlus className="size-4" /> {missingBook.length ? `Add book chapters (${missingBook.length})` : 'All book chapters added'}
          </Button>
          <Button size="sm" variant="outline" onClick={addTopic}><Plus className="size-4" /> Add a topic</Button>
          <Button size="sm" variant="outline" disabled={!rows.length} onClick={spread} title="Share the session's months evenly over the rows, in order"><CalendarRange className="size-4" /> Fill months evenly</Button>
          <span className="ml-auto text-xs text-muted-foreground">{rows.length} row(s){dirty ? ' · not saved' : ''}</span>
        </div>
      )}

      {/* rows */}
      {!rows.length ? (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          {canEdit ? 'No chapters yet. Add the book chapters or type the topics, then give each its months.' : 'The syllabus has not been written yet.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-10 px-2 py-2">#</th>
                <th className="px-2 py-2">Chapter / topic</th>
                <th className="w-[230px] px-2 py-2">Months</th>
                <th className="w-[170px] px-2 py-2">Progress</th>
                {canEdit && <th className="w-20 px-2 py-2" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const item = r.id ? progress.get(r.id) : null
                const st = item ? STATE[item.state] : null
                return (
                  <tr key={r.key} className="border-b border-border align-top last:border-0">
                    <td className="px-2 py-2 text-muted-foreground">{i + 1}</td>
                    <td className="space-y-1 px-2 py-2">
                      {canEdit ? (
                        <>
                          {bookChapters.length > 0 && (
                            <Select
                              value={r.courseChapterId ? String(r.courseChapterId) : TYPED}
                              onValueChange={(v) => {
                                if (v === TYPED) { set(r.key, { courseChapterId: null }); return }
                                const c = bookChapters.find((x) => String(x.id) === v)
                                set(r.key, { courseChapterId: c.id, title: `${c.number}. ${c.title}` })
                              }}
                            >
                              <SelectTrigger className="h-7 w-full text-xs">
                                <SelectValue>{(v) => (v === TYPED ? 'Typed topic (not a book chapter)' : (() => { const c = bookChapters.find((x) => String(x.id) === v); return c ? `Book chapter ${c.number}` : 'Book chapter' })())}</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={TYPED}>Typed topic (not a book chapter)</SelectItem>
                                {bookChapters.map((c) => <SelectItem key={c.id} value={String(c.id)} disabled={usedBook.has(c.id) && c.id !== r.courseChapterId}>{c.number}. {c.title}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          )}
                          <Input value={r.title} maxLength={200} placeholder="Chapter / topic" onChange={(e) => set(r.key, { title: e.target.value })} className="h-8" />
                          <Textarea value={r.details} maxLength={2000} rows={1} placeholder="Details (exercises, pages …) optional" onChange={(e) => set(r.key, { details: e.target.value })} className="min-h-8 text-xs" />
                        </>
                      ) : (
                        <>
                          <p className="font-medium">{r.title}</p>
                          {r.details && <p className="whitespace-pre-line text-xs text-muted-foreground">{r.details}</p>}
                        </>
                      )}
                    </td>
                    <td className="px-2 py-2">
                      {canEdit ? (
                        <div className="flex items-center gap-1">
                          <MonthSelect value={r.startMonth} months={months} placeholder="From" onChange={(v) => set(r.key, { startMonth: v, endMonth: r.endMonth && r.endMonth < v ? v : r.endMonth })} />
                          <span className="text-muted-foreground">–</span>
                          <MonthSelect value={r.endMonth} months={months.filter((m) => !r.startMonth || m >= r.startMonth)} placeholder="To" onChange={(v) => set(r.key, { endMonth: v })} />
                        </div>
                      ) : (
                        <span>{periodText(monthStart(r.startMonth), monthEnd(r.endMonth || r.startMonth)) || '—'}</span>
                      )}
                    </td>
                    <td className="space-y-1 px-2 py-2 text-xs">
                      {item ? (
                        <>
                          <div className="flex flex-wrap items-center gap-1">
                            <span className={cn('rounded-full px-2 py-0.5 font-medium', st.cls)}>{st.label}{item.doneOn ? ` ${shortDate(item.doneOn)}` : ''}</span>
                            {canTick && (
                              item.doneOn
                                ? <button type="button" className="text-muted-foreground underline-offset-2 hover:underline" onClick={() => tick(item, false)}>undo</button>
                                : <Button size="xs" variant="outline" className="h-6 px-1.5 text-[11px]" onClick={() => tick(item, true)}><Check className="size-3" /> Done</Button>
                            )}
                          </div>
                          <p className="text-muted-foreground">{item.lectures.count ? `${item.lectures.count} lecture(s), last ${shortDate(item.lectures.last)}` : 'No lecture recorded'}</p>
                        </>
                      ) : <span className="text-muted-foreground">Save to track</span>}
                    </td>
                    {canEdit && (
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-0.5">
                          <Button size="icon-xs" variant="ghost" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-3.5" /></Button>
                          <Button size="icon-xs" variant="ghost" title="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-3.5" /></Button>
                          <Button size="icon-xs" variant="ghost" title="Remove" className="text-destructive" onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}><Trash2 className="size-3.5" /></Button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* save */}
      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {dirty && <Button variant="ghost" disabled={busy} onClick={() => setRows(rowsOf(plan))}>Undo changes</Button>}
          <Button variant="outline" disabled={busy || (!dirty && Boolean(plan))} onClick={() => save()}>{canApprove ? 'Save' : 'Save draft'}</Button>
          {!canApprove && (
            <Button disabled={busy || !rows.length || (!dirty && status === 'submitted')} onClick={() => save({ submit: true })}>
              <Send className="size-4" /> {status === 'submitted' ? 'Submit again' : 'Submit to the office'}
            </Button>
          )}
          {canApprove && (
            <Button disabled={busy || !rows.length || (!dirty && status === 'approved')} onClick={() => save({ approve: true })}>
              <CheckCircle2 className="size-4" /> Save &amp; approve
            </Button>
          )}
        </div>
      )}

      <Dialog open={sendBack !== null} onOpenChange={(o) => !o && !busy && setSendBack(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Send back to the teacher</DialogTitle>
            <DialogDescription>The syllabus goes back to draft so the teacher can change it. Say what to change.</DialogDescription>
          </DialogHeader>
          <Textarea rows={4} value={sendBack ?? ''} maxLength={2000} onChange={(e) => setSendBack(e.target.value)} placeholder="e.g. Chapter 5 needs two months" />
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setSendBack(null)}>Back</Button>
            <Button disabled={busy} onClick={doSendBack}>Send back</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MonthSelect({ value, months, placeholder, onChange }) {
  return (
    <Select value={value || ''} onValueChange={onChange}>
      <SelectTrigger className="h-8 w-[100px] text-xs"><SelectValue>{(v) => (v ? periodText(`${v}-01`, `${v}-01`) : placeholder)}</SelectValue></SelectTrigger>
      <SelectContent>{months.map((m) => <SelectItem key={m} value={m}>{periodText(`${m}-01`, `${m}-01`)}</SelectItem>)}</SelectContent>
    </Select>
  )
}

export function ProgressBar({ summary, compact = false }) {
  const pct = (n) => (summary.total ? (n / summary.total) * 100 : 0)
  return (
    <div className={cn('space-y-1', !compact && 'rounded-xl border border-border bg-card p-3')}>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
        <span className="bg-emerald-500" style={{ width: `${pct(summary.done)}%` }} />
        <span className="bg-amber-400" style={{ width: `${pct(summary.behind)}%` }} />
        <span className="bg-sky-400" style={{ width: `${pct(summary.current)}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">
        <b className="text-foreground">{summary.done}</b> of {summary.total} done ({summary.percent}%)
        {summary.behind ? <> · <span className="text-amber-700 dark:text-amber-400">{summary.behind} behind</span></> : null}
        {summary.current ? ` · ${summary.current} this month` : ''}
        {!compact && summary.taught ? ` · lectures recorded on ${summary.taught}` : ''}
      </p>
    </div>
  )
}
