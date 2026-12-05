import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  BookOpen, FileText, NotebookPen, Pencil, PenSquare, Presentation, Printer, Trash2, Upload,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import RichText from '@/modules/homework/components/RichText'
import { classNameText, classLabelText } from '@/modules/homework/utils/labels'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import LectureLogDialog from '../components/LectureLogDialog'
import { LogPrint } from '../components/LecturePrint'
import {
  optionsService, materialsService, boardsService, openBoardService, deleteBoardService, logsService, deleteLogService,
} from '../services/lecture.service'
import { BACKGROUNDS } from '../utils/ink'
import { pagesText, shortDate, todayIso, withCampus } from '../utils/lectureFormat'

const ALL = 'all'
const NONE = 'none'
const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  const pad = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Lecture → Home. Teachers (and the office): start teaching from a course file / chapter or a blank
// whiteboard, their saved whiteboards, and the lecture record. Viewers (Principal, School Admin,
// Exam Controller): the lecture record of every teacher.
export default function LectureHomePage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { activeSession } = useSessionContext()
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const opts = useFeeQuery(campusId ? `${campusId}|lecture-options` : null, () => optionsService(campusId))
  const o = opts.data
  const canTeach = Boolean(o?.canTeach)
  const readAll = Boolean(o?.canReadAll)
  const link = (path, extra) => withCampus(path, campusId, canPick, extra)

  const [blankOpen, setBlankOpen] = useState(false)
  const [logDialog, setLogDialog] = useState(null) // { log } or { initial }
  const [confirm, setConfirm] = useState(null) // { kind: 'board' | 'log', item }
  const [stamp, setStamp] = useState(0)

  if (!campusId || opts.loading) return <Skeleton className="h-96 w-full rounded-2xl" />

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Lecture</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {canTeach ? 'Teach from your course files on the whiteboard and keep a record of every lecture' : 'What every teacher has taught, class by class'}
            {activeSession ? ` · ${activeSession.name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canPick && campuses.length > 0 && (
            <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
              <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue></SelectTrigger>
              <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <Button variant="outline" nativeButton={false} render={<Link to={link('/portal/course-content')} />}><BookOpen className="size-4" /> Course content</Button>
          {canTeach && <Button variant="outline" onClick={() => setBlankOpen(true)}><PenSquare className="size-4" /> Blank whiteboard</Button>}
          {canTeach && <Button onClick={() => setLogDialog({ initial: {} })}><NotebookPen className="size-4" /> Record lecture</Button>}
        </div>
      </div>
      {opts.error && <p className="text-sm text-destructive">{opts.error}</p>}

      {canTeach && <StartTeaching campusId={campusId} options={o} link={link} navigate={navigate} onRecord={(initial) => setLogDialog({ initial })} />}
      {canTeach && <MyBoards campusId={campusId} link={link} navigate={navigate} stamp={stamp} onDelete={(b) => setConfirm({ kind: 'board', item: b })} />}

      <LectureRecord
        campusId={campusId}
        options={o}
        readAll={readAll}
        params={params}
        setParams={setParams}
        stamp={stamp}
        campusName={campuses.find((c) => c.id === campusId)?.name}
        sessionName={activeSession?.name}
        onEdit={(log) => setLogDialog({ log })}
        onDelete={(log) => setConfirm({ kind: 'log', item: log })}
      />

      {logDialog && (
        <LectureLogDialog
          open
          onOpenChange={(v) => !v && setLogDialog(null)}
          campusId={campusId}
          options={o}
          log={logDialog.log}
          initial={logDialog.initial}
          onSaved={() => setStamp((n) => n + 1)}
        />
      )}
      <BlankBoardDialog open={blankOpen} onOpenChange={setBlankOpen} campusId={campusId} options={o} onOpened={(id) => navigate(link(`/portal/lecture/board/${id}`))} />

      <AlertDialog open={Boolean(confirm)} onOpenChange={(v) => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.kind === 'board' ? `Delete the whiteboard “${confirm?.item.title}”?` : 'Remove this lecture record?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'board'
                ? (confirm.item.material ? 'The writing saved on this course file is removed. The course file itself stays.' : 'All its pages and writing are removed.')
                : `${shortDate(confirm?.item.taughtOn)} · ${confirm?.item.subject?.name ?? ''}. This cannot be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                const c = confirm
                const r = c.kind === 'board' ? await deleteBoardService(campusId, c.item.id) : await deleteLogService(campusId, c.item.id)
                if (!r.success) { toast.error(r.message); return }
                toast.success(c.kind === 'board' ? 'Whiteboard deleted' : 'Lecture record removed')
                setConfirm(null)
                setStamp((n) => n + 1)
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ── Start teaching: class + subject → course files → chapter ─────────────────
function StartTeaching({ campusId, options, link, navigate, onRecord }) {
  const pairs = (options?.classes ?? []).flatMap((c) => c.subjects.filter((s) => options.canManage || s.mine).map((s) => ({
    key: `${c.id}-${s.id}`, classGroupId: c.id, className: c.name, subjectId: s.id, subjectName: s.name, mine: s.mine,
  })))
  const firstMine = pairs.find((p) => p.mine) ?? pairs[0]
  const [pick, setPick] = useState(null)
  const key = pick ?? firstMine?.key ?? ''
  const pair = pairs.find((p) => p.key === key)
  const mats = useFeeQuery(pair ? `${campusId}|teach-mats|${pair.key}` : null,
    () => materialsService(campusId, { classGroupId: pair.classGroupId, subjectId: pair.subjectId }))
  const [busy, setBusy] = useState(null)

  const present = async (m, chapter) => {
    setBusy(`${m.id}-${chapter?.id ?? 0}`)
    const r = await openBoardService(campusId, { materialId: m.id })
    setBusy(null)
    if (!r.success) { toast.error(r.message); return }
    navigate(link(`/portal/lecture/board/${r.data.id}`, chapter ? { page: chapter.startPage } : {}))
  }

  // a blank board with this book open beside it (read the book, write on the board)
  const boardWithBook = async (m) => {
    setBusy(`${m.id}-book`)
    const r = await openBoardService(campusId, {
      title: `${m.title} (whiteboard)`.slice(0, 200), background: 'plain',
      classGroupId: m.classGroup.id, subjectId: m.subject.id,
    })
    setBusy(null)
    if (!r.success) { toast.error(r.message); return }
    navigate(link(`/portal/lecture/board/${r.data.id}`, { side: m.id }))
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold"><Presentation className="size-5 text-primary" /> Start teaching</h2>
        {pairs.length > 0 && (
          <Select value={key} onValueChange={setPick}>
            <SelectTrigger className="h-8 w-72">
              <SelectValue>{(v) => { const p = pairs.find((x) => x.key === v); return p ? <span className="truncate"><RichText text={classNameText(p.className)} ordinal /> · {p.subjectName}</span> : 'Class and subject' }}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {pairs.map((p) => <SelectItem key={p.key} value={p.key}><RichText text={classNameText(p.className)} ordinal /> · {p.subjectName}{options.canManage && p.mine ? ' (yours)' : ''}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>
      {!pairs.length ? (
        <p className="text-sm text-muted-foreground">You have no classes in the timetable yet. A blank whiteboard can still be used.</p>
      ) : mats.loading ? <Skeleton className="h-24 w-full rounded-xl" />
        : mats.error ? <p className="text-sm text-destructive">{mats.error}</p>
          : !mats.data?.materials?.length ? (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              No course file for this class and subject yet.
              <Button size="sm" variant="outline" nativeButton={false} render={<Link to={link('/portal/course-content', { class: pair.classGroupId, subject: pair.subjectId })} />}>
                <Upload className="size-4" /> Upload one
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {mats.data.materials.map((m) => (
                <div key={m.id} className="rounded-xl border border-border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="size-5 text-red-600" />
                    <Link to={link(`/portal/course-content/${m.id}`)} className="min-w-0 flex-1 truncate text-sm font-semibold hover:underline">{m.title}</Link>
                    <span className="text-xs text-muted-foreground">{m.pageCount ? `${m.pageCount} pages` : ''}{m.lectures?.last ? ` · last taught ${shortDate(m.lectures.last)}` : ''}</span>
                    <Button size="sm" disabled={busy === `${m.id}-0`} onClick={() => present(m, null)}><Presentation className="size-4" /> Present</Button>
                    <Button size="sm" variant="outline" disabled={busy === `${m.id}-book`} onClick={() => boardWithBook(m)} title="A blank whiteboard with this book open beside it">
                      <BookOpen className="size-4" /> Board + book
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onRecord({ classGroupId: m.classGroup.id, subjectId: m.subject.id, materialId: m.id })}><NotebookPen className="size-4" /> Record</Button>
                  </div>
                  {m.chapters?.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.chapters.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          disabled={busy === `${m.id}-${c.id}`}
                          onClick={() => present(m, c)}
                          title={`Present chapter ${c.number} (${pagesText(c.startPage, c.endPage)})`}
                          className="rounded-lg border border-border px-2 py-1 text-left text-xs hover:border-primary hover:bg-primary/5"
                        >
                          <span className="font-medium">{c.number}. {c.title}</span>
                          <span className="ml-1 text-muted-foreground">{pagesText(c.startPage, c.endPage)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
    </section>
  )
}

// ── My whiteboards ─────────────────────────────────────────────────────────────
function MyBoards({ campusId, link, navigate, stamp, onDelete }) {
  const q = useFeeQuery(`${campusId}|boards|${stamp}`, () => boardsService(campusId))
  const boards = q.data?.boards ?? []
  if (q.loading) return <Skeleton className="h-24 w-full rounded-2xl" />
  if (!boards.length) return null
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">My whiteboards <span className="text-sm font-normal text-muted-foreground">(writing is saved, carry on where you stopped)</span></h2>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {boards.map((b) => (
          <div key={b.id} className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2">
            <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${b.material ? 'bg-red-50 text-red-600 dark:bg-red-950/40' : 'bg-sky-50 text-sky-600 dark:bg-sky-950/40'}`}>
              {b.material ? <FileText className="size-4" /> : <PenSquare className="size-4" />}
            </div>
            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => navigate(link(`/portal/lecture/board/${b.id}`))}>
              <p className="truncate text-sm font-medium">{b.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {b.material ? 'Course file' : `Blank · ${b.pageCount} page(s)`}
                {b.classGroup ? <> · <RichText text={classNameText(b.classGroup.name)} ordinal /></> : null}
                {b.subject ? ` · ${b.subject.name}` : ''} · {shortDate(b.updatedAt)}
              </p>
            </button>
            <Button size="icon-sm" variant="ghost" title="Delete whiteboard" onClick={() => onDelete(b)}><Trash2 className="size-4" /></Button>
          </div>
        ))}
      </div>
    </section>
  )
}

// ── Lecture record ─────────────────────────────────────────────────────────────
function LectureRecord({ campusId, options, readAll, params, setParams, stamp, campusName, sessionName, onEdit, onDelete }) {
  const from = params.get('from') ?? daysAgo(6)
  const to = params.get('to') ?? todayIso()
  const classId = params.get('class') ?? ALL
  const subjectId = params.get('subject') ?? ALL
  const teacherId = params.get('teacher') ?? ALL
  const setParam = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === ALL) next.delete(k)
      else next.set(k, String(v))
    }
    setParams(next, { replace: true })
  }
  const filters = {
    from: from || undefined,
    to: to || undefined,
    classGroupId: classId !== ALL ? classId : undefined,
    subjectId: subjectId !== ALL ? subjectId : undefined,
    staffId: teacherId !== ALL ? teacherId : undefined,
  }
  const q = useFeeQuery(`${campusId}|logs|${JSON.stringify(filters)}|${stamp}`, () => logsService(campusId, filters))
  const logs = q.data?.logs ?? []
  const classes = options?.classes ?? []
  const cls = classes.find((c) => String(c.id) === classId)
  const subjects = cls ? cls.subjects : [...new Map(classes.flatMap((c) => c.subjects).map((s) => [s.id, s])).values()].sort((a, b) => a.name.localeCompare(b.name))
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 className="font-semibold">{readAll ? 'Lecture record' : 'My lecture record'}</h2>
        <Button size="sm" variant="outline" disabled={!logs.length} onClick={() => printer.print(
          <LogPrint logs={logs} titleUrl={branding.titleUrl} campusName={campusName} caption={`${sessionName ?? ''} · ${from ? shortDate(from) : 'start'} to ${to ? shortDate(to) : 'today'}`} />, 'landscape',
        )}><Printer className="size-4" /> Print</Button>
      </div>
      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-2">
        <div className="space-y-0.5"><Label className="text-xs">From</Label><Input type="date" className="h-8 w-40" value={from} max={to || undefined} onChange={(e) => setParam({ from: e.target.value })} /></div>
        <div className="space-y-0.5"><Label className="text-xs">To</Label><Input type="date" className="h-8 w-40" value={to} min={from || undefined} onChange={(e) => setParam({ to: e.target.value })} /></div>
        <Select value={classId} onValueChange={(v) => setParam({ class: v, subject: ALL })}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === ALL ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All classes</SelectItem>
            {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={subjectId} onValueChange={(v) => setParam({ subject: v })}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === ALL ? 'All subjects' : subjects.find((s) => String(s.id) === v)?.name ?? 'Subject')}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All subjects</SelectItem>
            {subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {readAll && (
          <Select value={teacherId} onValueChange={(v) => setParam({ teacher: v })}>
            <SelectTrigger className="h-8 w-48"><SelectValue>{(v) => (v === ALL ? 'All teachers' : options?.teachers?.find((t) => String(t.id) === v)?.name ?? 'Teacher')}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All teachers</SelectItem>
              {(options?.teachers ?? []).map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <span className="ml-auto self-center text-xs text-muted-foreground">{q.loading ? '' : `${logs.length} lecture(s)`}</span>
      </div>

      {q.loading ? <Skeleton className="h-40 w-full rounded-xl" />
        : q.error ? <p className="text-sm text-destructive">{q.error}</p>
          : !logs.length ? <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">No lectures recorded in these dates.</div>
            : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40">
                    <tr className="text-left text-xs text-muted-foreground">
                      {['Date', 'Class', 'Subject', ...(readAll ? ['Teacher'] : []), 'Course / chapter', 'Pages', 'Topic', ''].map((h, i) => <th key={`${h}${i}`} className="px-3 py-2 font-medium">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {logs.map((l) => (
                      <tr key={l.id} className="align-top">
                        <td className="whitespace-nowrap px-3 py-1.5">{shortDate(l.taughtOn)}</td>
                        <td className="px-3 py-1.5"><RichText text={classLabelText(l.classGroup?.name, l.section?.name)} ordinal /></td>
                        <td className="px-3 py-1.5">{l.subject?.name}</td>
                        {readAll && <td className="px-3 py-1.5">{l.teacher?.name ?? '—'}</td>}
                        <td className="px-3 py-1.5 text-xs">
                          {l.material ? <span className="font-medium">{l.material.title}</span> : '—'}
                          {l.chapter && <div className="text-muted-foreground">Ch. {l.chapter.number}: {l.chapter.title}</div>}
                        </td>
                        <td className="px-3 py-1.5 text-xs">{l.pages ?? ''}</td>
                        <td className="px-3 py-1.5 text-xs">
                          {l.topic ?? ''}
                          {l.notes && <div className="text-muted-foreground">{l.notes}</div>}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1 text-right">
                          {l.canEdit && (
                            <>
                              <Button size="icon-sm" variant="ghost" title="Edit" onClick={() => onEdit(l)}><Pencil className="size-3.5" /></Button>
                              <Button size="icon-sm" variant="ghost" title="Remove" onClick={() => onDelete(l)}><Trash2 className="size-3.5" /></Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      {printer.portal}
    </section>
  )
}

// ── Blank whiteboard ───────────────────────────────────────────────────────────
function BlankBoardDialog({ open, onOpenChange, campusId, options, onOpened }) {
  const [form, setForm] = useState({ title: '', background: 'plain', pair: NONE })
  const [busy, setBusy] = useState(false)
  const pairs = (options?.classes ?? []).flatMap((c) => c.subjects.filter((s) => options.canManage || s.mine).map((s) => ({
    key: `${c.id}-${s.id}`, classGroupId: c.id, className: c.name, subjectId: s.id, subjectName: s.name,
  })))
  const create = async () => {
    setBusy(true)
    const p = pairs.find((x) => x.key === form.pair)
    const r = await openBoardService(campusId, {
      title: form.title.trim() || undefined, background: form.background,
      ...(p ? { classGroupId: p.classGroupId, subjectId: p.subjectId } : {}),
    })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    onOpenChange(false)
    setForm({ title: '', background: 'plain', pair: NONE })
    onOpened(r.data.id)
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Blank whiteboard</DialogTitle>
          <DialogDescription>Pages to write on, without a course file. Add as many pages as you need; the writing is saved.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label>Title</Label><Input value={form.title} maxLength={200} placeholder="e.g. Quadratic equations, worked examples" onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} /></div>
          <div className="space-y-1">
            <Label>Background</Label>
            <Select value={form.background} onValueChange={(v) => setForm((f) => ({ ...f, background: v }))}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => BACKGROUNDS.find((b) => b.value === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>{BACKGROUNDS.map((b) => <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {pairs.length > 0 && (
            <div className="space-y-1">
              <Label>Class and subject (optional)</Label>
              <Select value={form.pair} onValueChange={(v) => setForm((f) => ({ ...f, pair: v }))}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => { const p = pairs.find((x) => x.key === v); return p ? <span><RichText text={classNameText(p.className)} ordinal /> · {p.subjectName}</span> : 'None' }}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {pairs.map((p) => <SelectItem key={p.key} value={p.key}><RichText text={classNameText(p.className)} ordinal /> · {p.subjectName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy} onClick={create}><PenSquare className="size-4" /> Open whiteboard</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
