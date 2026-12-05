import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  BookOpen, EyeOff, FileText, Layers, NotebookPen, Presentation, Printer, RotateCcw, Search, Trash2, Upload, Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import MaterialDialog from '../components/MaterialDialog'
import { CoveragePrint } from '../components/LecturePrint'
import {
  optionsService, materialsService, coverageService, deletedMaterialsService, restoreMaterialService, purgeMaterialService, openBoardService,
} from '../services/lecture.service'
import { fileSize, shortDate, withCampus } from '../utils/lectureFormat'

const LEVELS = [
  { value: 'pre_primary', label: 'Pre-Primary' }, { value: 'primary', label: 'Primary' }, { value: 'middle', label: 'Middle' },
  { value: 'secondary', label: 'Secondary' }, { value: 'higher_secondary', label: 'Higher Secondary' },
]
const ALL = 'all'

const Empty = ({ children }) => <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">{children}</div>

// Lecture → Course content. Teachers: the PDFs of the classes + subjects they teach (upload, split
// into chapters, present). Office / viewers: every upload class-wise, subject-wise, teacher-wise,
// the coverage of the timetable (what has content, what was taught) and Recently deleted.
export default function CourseContentPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { activeSession } = useSessionContext()
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const opts = useFeeQuery(campusId ? `${campusId}|lecture-options` : null, () => optionsService(campusId))
  const o = opts.data
  const readAll = Boolean(o?.canReadAll)
  const canManage = Boolean(o?.canManage)
  const canUpload = Boolean(o?.canManage || o?.classes?.some((c) => c.subjects.some((s) => s.mine)))

  const VIEWS = [
    { value: 'class', label: 'Class-wise', icon: Layers },
    { value: 'subject', label: 'Subject-wise', icon: BookOpen },
    ...(readAll ? [{ value: 'teacher', label: 'Teacher-wise', icon: Users }, { value: 'coverage', label: 'Coverage', icon: FileText }] : []),
    ...(canManage ? [{ value: 'deleted', label: 'Recently deleted', icon: Trash2 }] : []),
  ]
  const view = VIEWS.some((v) => v.value === params.get('view')) ? params.get('view') : 'class'
  const level = params.get('level') ?? ALL
  const classId = params.get('class') ?? ALL
  const subjectId = params.get('subject') ?? ALL
  const teacherId = params.get('teacher') ?? ALL
  const search = params.get('q') ?? ''
  const setParam = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === '' || v === ALL) next.delete(k)
      else next.set(k, String(v))
    }
    setParams(next, { replace: true })
  }

  const [stamp, setStamp] = useState(0)
  const listKey = campusId && o && view !== 'coverage' && view !== 'deleted' ? `${campusId}|materials|${stamp}` : null
  const list = useFeeQuery(listKey, () => materialsService(campusId, {}))
  const cov = useFeeQuery(campusId && view === 'coverage' ? `${campusId}|coverage|${stamp}` : null, () => coverageService(campusId))
  const del = useFeeQuery(campusId && view === 'deleted' ? `${campusId}|deleted|${stamp}` : null, () => deletedMaterialsService(campusId))
  const [upload, setUpload] = useState(null) // defaults for a new upload
  const [purge, setPurge] = useState(null)
  const [busy, setBusy] = useState(false)
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)

  const classes = o?.classes ?? []
  const levelOf = new Map(classes.map((c) => [c.id, c.academicLevel]))
  const levels = LEVELS.filter((l) => classes.some((c) => c.academicLevel === l.value))
  const shownClasses = classes.filter((c) => level === ALL || c.academicLevel === level)
  const subjects = [...new Map(shownClasses.flatMap((c) => c.subjects).map((s) => [s.id, { id: s.id, name: s.name }])).values()].sort((a, b) => a.name.localeCompare(b.name))
  const teachers = o?.teachers ?? []

  const match = (m) => (level === ALL || levelOf.get(m.classGroup.id) === level)
    && (classId === ALL || String(m.classGroup.id) === classId)
    && (subjectId === ALL || String(m.subject.id) === subjectId)
    && (teacherId === ALL || (teacherId === 'office' ? !m.teacher : String(m.teacher?.id) === teacherId))
    && (!search || `${m.title} ${m.file.name ?? ''} ${m.description ?? ''}`.toLowerCase().includes(search.toLowerCase()))
  const materials = (list.data?.materials ?? []).filter(match)
  const coverage = (cov.data?.rows ?? []).filter((r) => (level === ALL || r.classGroup.academicLevel === level)
    && (classId === ALL || String(r.classGroup.id) === classId)
    && (subjectId === ALL || String(r.subject.id) === subjectId)
    && (teacherId === ALL || r.teachers.some((t) => String(t.id) === teacherId)))

  const isMine = (m) => classes.some((c) => c.id === m.classGroup.id && c.subjects.some((s) => s.id === m.subject.id && s.mine))
  const present = async (m) => {
    const r = await openBoardService(campusId, { materialId: m.id })
    if (!r.success) { toast.error(r.message); return }
    navigate(withCampus(`/portal/lecture/board/${r.data.id}`, campusId, canPick))
  }
  const open = (m) => navigate(withCampus(`/portal/course-content/${m.id}`, campusId, canPick))

  const restore = async (m) => {
    const r = await restoreMaterialService(campusId, m.id)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Restored')
    setStamp((n) => n + 1)
  }
  const purgeNow = async () => {
    setBusy(true)
    const r = await purgeMaterialService(campusId, purge.id)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Deleted permanently')
    setPurge(null)
    setStamp((n) => n + 1)
  }

  // groups for the three list views
  const groups = (() => {
    const out = new Map()
    const add = (key, title, sort, m) => {
      if (!out.has(key)) out.set(key, { key, title, sort, items: [] })
      out.get(key).items.push(m)
    }
    for (const m of materials) {
      if (view === 'subject') add(`s${m.subject.id}`, m.subject.name, m.subject.name, m)
      else if (view === 'teacher') add(m.teacher ? `t${m.teacher.id}` : 'office', m.teacher?.name ?? 'Office uploads', m.teacher ? `0${m.teacher.name}` : '1', m)
      else add(`c${m.classGroup.id}`, <RichText text={classNameText(m.classGroup.name)} ordinal />, `${String(m.classGroup.level ?? 0).padStart(3, '0')}${m.classGroup.name}`, m)
    }
    return [...out.values()].sort((a, b) => String(a.sort).localeCompare(String(b.sort)))
  })()

  const filterBar = view !== 'deleted' && (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2">
      {levels.length > 1 && (
        <Select value={level} onValueChange={(v) => setParam({ level: v, class: ALL })}>
          <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === ALL ? 'All levels' : LEVELS.find((l) => l.value === v)?.label)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All levels</SelectItem>
            {levels.map((l) => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      <Select value={classId} onValueChange={(v) => setParam({ class: v })}>
        <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === ALL ? 'All classes' : <RichText text={classNameText(classes.find((c) => String(c.id) === v)?.name)} ordinal />)}</SelectValue></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All classes</SelectItem>
          {shownClasses.map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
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
          <SelectTrigger className="h-8 w-48"><SelectValue>{(v) => (v === ALL ? 'All teachers' : v === 'office' ? 'Office uploads' : teachers.find((t) => String(t.id) === v)?.name ?? 'Teacher')}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All teachers</SelectItem>
            {view !== 'coverage' && <SelectItem value="office">Office uploads</SelectItem>}
            {teachers.map((t) => <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      {view !== 'coverage' && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 w-52 pl-7" placeholder="Search title" defaultValue={search} onChange={(e) => setParam({ q: e.target.value })} />
        </div>
      )}
      {view === 'coverage' && coverage.length > 0 && (
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => printer.print(
          <CoveragePrint rows={coverage} titleUrl={branding.titleUrl} campusName={campuses.find((c) => c.id === campusId)?.name} caption={activeSession?.name} />, 'landscape',
        )}><Printer className="size-4" /> Print</Button>
      )}
    </div>
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Course content</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {readAll ? 'Books and notes (PDF) uploaded for every class and subject' : 'Books and notes (PDF) of the classes and subjects you teach'}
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
          <Button variant="outline" nativeButton={false} render={<Link to={withCampus('/portal/lecture', campusId, canPick)} />}><NotebookPen className="size-4" /> Lecture home</Button>
          {canUpload && <Button onClick={() => setUpload({ classGroupId: classId !== ALL ? classId : '', subjectId: subjectId !== ALL ? subjectId : '' })}><Upload className="size-4" /> Upload PDF</Button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-border">
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            onClick={() => setParam({ view: v.value === 'class' ? null : v.value })}
            className={cn('-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm', view === v.value ? 'border-primary font-medium text-primary' : 'border-transparent text-muted-foreground hover:text-foreground')}
          >
            <v.icon className="size-4" /> {v.label}
          </button>
        ))}
      </div>

      {filterBar}

      {opts.error && <p className="text-sm text-destructive">{opts.error}</p>}

      {/* lists */}
      {['class', 'subject', 'teacher'].includes(view) && (
        list.loading || !o ? <Skeleton className="h-64 w-full rounded-2xl" />
          : list.error ? <p className="text-sm text-destructive">{list.error}</p>
            : !classes.length && !readAll ? <Empty>You have no classes in the timetable yet, so there is nothing to upload for.</Empty>
              : !materials.length ? (
                <Empty>
                  {list.data?.materials?.length ? 'Nothing matches the filters.' : 'No course content uploaded yet.'}
                  {canUpload && !list.data?.materials?.length && <div className="mt-3"><Button size="sm" onClick={() => setUpload({})}><Upload className="size-4" /> Upload the first PDF</Button></div>}
                </Empty>
              ) : (
                <div className="space-y-5">
                  {groups.map((g) => (
                    <section key={g.key} className="space-y-2">
                      <h2 className="flex items-center gap-2 text-sm font-semibold">{g.title} <span className="font-normal text-muted-foreground">· {g.items.length} file(s)</span></h2>
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {g.items.map((m) => (
                          <MaterialCard key={m.id} m={m} view={view} onOpen={() => open(m)} onPresent={o?.canTeach && (canManage || isMine(m)) ? () => present(m) : null} />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )
      )}

      {view === 'coverage' && (
        cov.loading ? <Skeleton className="h-64 w-full rounded-2xl" />
          : cov.error ? <p className="text-sm text-destructive">{cov.error}</p>
            : !coverage.length ? <Empty>No class + subject in the timetable matches the filters.</Empty>
              : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">
                    Every class + subject of the timetable: {coverage.filter((r) => r.materials).length} of {coverage.length} have course content,
                    {' '}{coverage.filter((r) => r.lectures.count).length} have lectures recorded. Rows in amber have no content yet.
                  </p>
                  <div className="overflow-x-auto rounded-xl border border-border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/40">
                        <tr className="text-left text-xs text-muted-foreground">
                          {['Class', 'Subject', 'Teacher(s) · uploads', 'Files', 'Chapters', 'Pages', 'Lectures', 'Last taught', 'Last upload'].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {coverage.map((r) => (
                          <tr
                            key={`${r.classGroup.id}-${r.subject.id}`}
                            className={cn('cursor-pointer hover:bg-muted/40', !r.materials && 'bg-amber-50/70 dark:bg-amber-950/20')}
                            onClick={() => setParam({ view: null, class: r.classGroup.id, subject: r.subject.id })}
                          >
                            <td className="px-3 py-1.5"><RichText text={classNameText(r.classGroup.name)} ordinal /></td>
                            <td className="px-3 py-1.5">{r.subject.name}</td>
                            <td className="px-3 py-1.5 text-xs">{r.teachers.map((t) => `${t.name} · ${t.uploads}`).join(', ') || '—'}</td>
                            <td className="px-3 py-1.5 tabular-nums">{r.materials || <span className="text-amber-700 dark:text-amber-400">none</span>}</td>
                            <td className="px-3 py-1.5 tabular-nums">{r.chapters || ''}</td>
                            <td className="px-3 py-1.5 tabular-nums">{r.pages || ''}</td>
                            <td className="px-3 py-1.5 tabular-nums">{r.lectures.count || ''}</td>
                            <td className="px-3 py-1.5 text-xs">{r.lectures.last ? shortDate(r.lectures.last) : ''}</td>
                            <td className="px-3 py-1.5 text-xs">{r.lastUpload ? shortDate(r.lastUpload) : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )
      )}

      {view === 'deleted' && (
        del.loading ? <Skeleton className="h-48 w-full rounded-2xl" />
          : del.error ? <p className="text-sm text-destructive">{del.error}</p>
            : !del.data?.materials?.length ? <Empty>Nothing was deleted.</Empty>
              : (
                <div className="divide-y divide-border rounded-xl border border-border">
                  {del.data.materials.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
                      <FileText className="size-5 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{m.title}</p>
                        <p className="text-xs text-muted-foreground">
                          <RichText text={classNameText(m.classGroup.name)} ordinal /> · {m.subject.name} · {m.teacher?.name ?? 'Office upload'}
                          {' · '}deleted {shortDate(m.deletedAt)}{m.deletedBy ? ` by ${m.deletedBy}` : ''}
                        </p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => restore(m)}><RotateCcw className="size-4" /> Restore</Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setPurge(m)}><Trash2 className="size-4" /> Delete permanently</Button>
                    </div>
                  ))}
                </div>
              )
      )}

      <MaterialDialog
        open={Boolean(upload)}
        onOpenChange={(v) => !v && setUpload(null)}
        campusId={campusId}
        options={o}
        defaults={upload}
        onDone={(id) => { setStamp((n) => n + 1); navigate(withCampus(`/portal/course-content/${id}`, campusId, canPick)) }}
      />

      <AlertDialog open={Boolean(purge)} onOpenChange={(v) => !v && !busy && setPurge(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{purge?.title}” permanently?</AlertDialogTitle>
            <AlertDialogDescription>The PDF file, its chapters and the whiteboard writing on it are removed for good. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Back</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={purgeNow}>Delete permanently</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {printer.portal}
    </div>
  )
}

function MaterialCard({ m, view, onOpen, onPresent }) {
  return (
    <div className="flex flex-col rounded-xl border border-border bg-card p-3 shadow-xs transition hover:border-primary/40">
      <button type="button" onClick={onOpen} className="flex items-start gap-3 text-left">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-950/40"><FileText className="size-5" /></div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold">{m.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {view !== 'class' && <><RichText text={classNameText(m.classGroup.name)} ordinal /> · </>}
            {view !== 'subject' && <>{m.subject.name} · </>}
            {view !== 'teacher' && <>{m.teacher?.name ?? 'Office upload'}</>}
          </p>
        </div>
      </button>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {m.pageCount ? <span>{m.pageCount} pages</span> : null}
        <span>{m.chapters?.length ? `${m.chapters.length} chapter(s)` : 'not split'}</span>
        {m.file.size ? <span>{fileSize(m.file.size)}</span> : null}
        <span>{m.lectures?.count ? `${m.lectures.count} lecture(s), last ${shortDate(m.lectures.last)}` : 'not taught yet'}</span>
        {!m.visibleToStudents && <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400"><EyeOff className="size-3" /> hidden from students</span>}
      </div>
      <div className="mt-auto flex gap-2 pt-3">
        <Button size="sm" variant="outline" className="flex-1" onClick={onOpen}><BookOpen className="size-4" /> Open</Button>
        {onPresent && <Button size="sm" className="flex-1" onClick={onPresent}><Presentation className="size-4" /> Present</Button>}
      </div>
    </div>
  )
}
