import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { ChevronLeft, ChevronRight, Pencil, Plus, School } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { listExamsService, getExamService, setExamStatusService } from '../services/exams.service'
import { schoolExamStatusService } from '../services/schoolExams.service'
import { paperMakingAccessService } from '../services/examExtras.service'
import { useRoleContext } from '@/modules/auth/hooks/useRoleContext'
import { STATUS, STATUS_ORDER, dateRange, kindLabel, longDate } from '../utils/examFormat'
import { StatusPill } from './Bits'
import ExamDialog from './ExamDialog'

// Pages of the Examination area, in four groups that follow the sidebar (Schedule / Papers /
// Enrollment / Reports): the page shows the tabs of the group it is in, and the exam schedule
// (Exams, Date sheet) stays in front on every group (step 38) so it is always one click away.
// `examFree` = the page belongs to no exam (no exam picker / exam card).
const TABS = [
  { path: 'list', label: 'Exams', group: 'schedule', pinned: true, show: (can) => can('read', 'Exam') },
  { path: 'date-sheet', label: 'Date sheet', group: 'schedule', pinned: true, show: (can) => can('read', 'Exam'), needsExam: true },
  // papers of a subject per class level + who enters their marks (step 39)
  { path: 'syllabus', label: 'Course articulation', group: 'schedule', show: (can) => can('read', 'ExamContent') || can('write', 'ExamContent'), needsExam: true },
  { path: 'class-tests', label: 'Class tests & quizzes', group: 'schedule', examFree: true, show: (can) => can('read', 'ClassTest') || can('schedule', 'ClassTest') },
  { path: 'question-bank', label: 'Question bank', group: 'papers', examFree: true, show: (can) => can('read', 'ExamContent') || can('write', 'ExamContent') },
  { path: 'papers', label: 'Papers (question / answer / model)', group: 'papers', show: (can) => can('read', 'ExamPaperFile') || can('upload', 'ExamPaperFile'), needsExam: true },
  // the exam office and the admins; a teacher only where the exam office opened it (paperMaking)
  { path: 'paper-making', label: 'Paper making', group: 'papers', show: (can, flags) => can('manage', 'ExamContent') || flags.paperMaking, needsExam: true },
  { path: 'roll-numbers', label: 'Roll numbers & admit cards', group: 'enrollment', show: (can) => can('read', 'ExamResults'), needsExam: true },
  { path: 'exclusions', label: 'Left out of the exam', group: 'enrollment', show: (can) => can('read', 'ExamResults'), needsExam: true },
  { path: 'sitting-plan', label: 'Sitting plan', group: 'enrollment', show: (can) => can('read', 'ExamResults'), needsExam: true },
  // the hall supervisor writes the answer sheet / continuation sheet numbers of their hall (step 42)
  { path: 'hall', label: 'Exam hall', group: 'enrollment', show: (can) => can('read', 'Exam'), needsExam: true },
  { path: 'award-lists', label: 'Award lists', group: 'enrollment', show: (can) => can('read', 'ExamMarks') || can('enter', 'ExamMarks'), needsExam: true },
  { path: 'results', label: 'Results & DMCs', group: 'reports', show: (can) => can('read', 'ExamResults') || can('enter', 'ExamMarks'), needsExam: true },
  { path: 'gazette', label: 'Gazette', group: 'reports', show: (can) => can('read', 'ExamResults'), needsExam: true },
  { path: 'reports', label: 'Evaluation', group: 'reports', show: (can) => can('read', 'ExamResults') || can('enter', 'ExamMarks'), needsExam: true },
  { path: 'progress', label: 'Progress reports', group: 'reports', examFree: true, show: (can) => can('read', 'ExamResults') || can('enter', 'ExamMarks') },
  { path: 'fines', label: 'Exam fines', group: 'reports', show: (can) => can('read', 'ExamFine'), needsExam: true },
  { path: 'attendance', label: 'Exam attendance', group: 'reports', show: (can) => can('read', 'ExamResults'), needsExam: true },
]

// Examination: one page with tabs. The campus (own / Working campus / picker) and the exam
// (?exam=) are chosen here; children get them from the outlet context with the print helper.
export default function ExamsLayout() {
  const ability = useAbility(AbilityContext)
  const can = (a, s) => ability.can(a, s)
  const canManage = can('update', 'Exam')
  const { activeRole } = useRoleContext()
  const canBoth = can('manage', 'SchoolExam') // Super Admin, School Admin: exams for both campuses
  const { activeSession } = useSessionContext()
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const [params, setParams] = useSearchParams()
  const { pathname } = useLocation()
  const sessionId = activeSession?.id ?? null
  const [editing, setEditing] = useState(null) // {} new, or the exam
  const [confirm, setConfirm] = useState(null) // { status, message }
  const [busy, setBusy] = useState(false)
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)
  // a teacher: paper making only where the exam office opened it (step 38)
  const askAccess = Boolean(campusId) && can('write', 'ExamContent') && !can('manage', 'ExamContent')
  const access = useFeeQuery(askAccess ? `${campusId}|paper-making-access` : null, () => paperMakingAccessService(campusId))
  const flags = { paperMaking: Boolean(access.data?.allowed) }

  const exams = useFeeQuery(campusId && sessionId ? `${campusId}|${sessionId}|exams` : null, () => listExamsService(campusId, { sessionId }))
  const list = exams.data?.exams ?? []
  const wanted = Number(params.get('exam')) || null
  const examId = list.some((e) => e.id === wanted) ? wanted : list[0]?.id ?? null
  const exam = useFeeQuery(campusId && examId ? `${campusId}|exam|${examId}` : null, () => getExamService(campusId, examId))
  const current = exam.data?.exam ?? null

  const query = (extra = {}) => {
    const q = new URLSearchParams()
    if (canPick && campusId) q.set('campus', String(campusId))
    if (examId) q.set('exam', String(examId))
    for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined) q.set(k, String(v))
    const s = q.toString()
    return s ? `?${s}` : ''
  }
  const pickExam = (id) => {
    const next = new URLSearchParams(params)
    next.set('exam', String(id))
    for (const k of ['class', 'section', 'list', 'tab']) next.delete(k)
    setParams(next)
  }
  const reloadAll = () => { exams.reload(); exam.reload() }

  // A linked exam (both campuses) moves on every campus when the user can manage school exams.
  const moveBoth = async (status, force) => {
    setBusy(true)
    const result = await schoolExamStatusService(current.schoolExamId, { status, force })
    setBusy(false)
    if (!result.success) {
      if (status === 'published' && !force && /not submitted/i.test(result.message ?? '')) setConfirm({ status, message: result.message })
      else toast.error(result.message)
      return
    }
    const problems = result.data?.problems ?? []
    if (status === 'published' && !force && problems.some((p) => /not submitted/i.test(p))) {
      setConfirm({ status, message: problems.join(' ') })
      reloadAll()
      return
    }
    setConfirm(null)
    if (problems.length) toast.warning(result.message, { duration: 8000 })
    else toast.success(`Exam is now: ${STATUS[status].label} (both campuses)`)
    reloadAll()
  }

  const move = async (status, force = false) => {
    if (current?.schoolExamId && canBoth) return moveBoth(status, force)
    setBusy(true)
    const result = await setExamStatusService(campusId, examId, { status, force })
    setBusy(false)
    if (!result.success) {
      if (status === 'published' && !force && /not submitted/i.test(result.message ?? '')) {
        setConfirm({ status, message: result.message })
        return
      }
      toast.error(result.message)
      return
    }
    setConfirm(null)
    toast.success(`Exam is now: ${STATUS[status].label}`)
    reloadAll()
  }

  // only the tabs of the group of the page that is open (see TABS)
  const here = TABS.find((t) => pathname.split('/').includes(t.path))
  const group = here?.group ?? 'schedule'
  const tabs = TABS.filter((t) => t.show(can, flags) && (t.group === group || t.pinned))
  const examFree = Boolean(here?.examFree) // the bank, class tests, progress: no exam picker / exam card
  const idx = current ? STATUS_ORDER.indexOf(current.status) : -1
  const next = idx >= 0 && idx < STATUS_ORDER.length - 1 ? STATUS_ORDER[idx + 1] : null
  const prev = idx > 0 ? STATUS_ORDER[idx - 1] : null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Examination</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Date sheets, roll numbers, award lists, results and DMCs{activeSession ? ` · ${activeSession.name}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canPick && campuses.length > 0 && (
            <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
              <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue></SelectTrigger>
              <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          )}
          {list.length > 0 && !examFree && (
            <Select value={examId ? String(examId) : ''} onValueChange={(v) => pickExam(v)}>
              <SelectTrigger className="h-8 w-56"><SelectValue>{(v) => list.find((e) => String(e.id) === v)?.name ?? 'Exam'}</SelectValue></SelectTrigger>
              <SelectContent>
                {list.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {canManage && !examFree && (
            <Button type="button" size="sm" onClick={() => setEditing({})}><Plus className="mr-1 size-3.5" />New exam</Button>
          )}
        </div>
      </div>

      {current && !examFree && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-card px-4 py-2.5">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {current.name} <StatusPill status={current.status} />
              {current.schoolExamId && (
                <span className="rounded-full border border-primary/40 px-2 py-0.5 text-[11px] font-medium text-primary">Both campuses</span>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {kindLabel(current.kind)} · {dateRange(current.startDate, current.endDate)} · pass {current.passPercent}% ({current.passPolicy === 'aggregate' ? 'aggregate marks' : 'single paper'} policy){current.resultDeclareOn ? ` · result on ${longDate(current.resultDeclareOn)}` : ''} · {STATUS[current.status]?.hint}
            </p>
          </div>
          {canManage && (
            <div className="ml-auto flex flex-wrap items-center gap-1">
              {current.schoolExamId && canBoth && (
                <Link to={`/portal/school-exams?id=${current.schoolExamId}`} title="Date sheet by class, roll numbers, results and gazette for both campuses at once"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-primary/40 px-2.5 text-xs font-medium text-primary hover:bg-primary/10">
                  <School className="size-3.5" />Both campuses: date sheet, roll nos, results
                </Link>
              )}
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(current)}><Pencil className="mr-1 size-3.5" />Edit</Button>
              {prev && (
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => move(prev)}>
                  <ChevronLeft className="mr-0.5 size-3.5" />Back to {STATUS[prev].label}
                </Button>
              )}
              {next && (
                <Button type="button" size="sm" disabled={busy} onClick={() => move(next)}>
                  {next === 'scheduled' ? 'Publish date sheet' : next === 'marking' ? 'All papers over' : 'Publish result'}
                  <ChevronRight className="ml-0.5 size-3.5" />
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {tabs.filter((t) => !t.needsExam || examId).length > 1 && <nav className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
        {tabs.filter((t) => !t.needsExam || examId).map((t, i, shown) => [
          // a thin line between the pinned schedule tabs and the group's own tabs
          group !== 'schedule' && i > 0 && shown[i - 1].pinned && !t.pinned
            ? <span key={`${t.path}-sep`} aria-hidden className="my-2 w-px shrink-0 bg-border" /> : null,
          <NavLink
            key={t.path}
            to={`${t.path}${query()}`}
            className={({ isActive }) => cn(
              '-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm',
              isActive ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </NavLink>,
        ])}
      </nav>}

      {!campusId || !sessionId ? (
        <p className="text-sm text-muted-foreground">{!campusId ? 'Choose a campus.' : 'Choose an academic session.'}</p>
      ) : exams.loading ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : exams.error ? (
        <Alert variant="destructive"><AlertDescription>{exams.error}</AlertDescription></Alert>
      ) : !examId && TABS.find((t) => pathname.split('/').includes(t.path))?.needsExam ? (
        // A page that works on one exam, but the session has none yet.
        <div className="rounded-2xl border border-dashed border-border px-4 py-14 text-center">
          <p className="font-medium">No exams in this session yet{activeSession ? ` (${activeSession.name})` : ''}.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {canManage
              ? 'Create an exam first (e.g. “First Term Examination”). Its date sheet, roll numbers, award lists, results, course articulation and papers then show here.'
              : 'The exam office has not created an exam yet. This page fills in once they do.'}
          </p>
          {canManage && <Button type="button" size="sm" className="mt-4" onClick={() => setEditing({})}><Plus className="mr-1 size-3.5" />Create the first exam</Button>}
        </div>
      ) : (
        <Outlet context={{
          campusId, sessionId, exams: list, examId, exam: current, examLoading: exam.loading, examError: exam.error,
          reloadExam: exam.reload, reloadAll, pickExam, query, canManage, can, printer, branding,
          canWriteContent: can('manage', 'ExamContent') || can('write', 'ExamContent'),
          paperMaking: can('manage', 'ExamContent') || flags.paperMaking,
          newExam: () => setEditing({}),
        }} />
      )}

      {printer.portal}

      <ExamDialog
        target={editing}
        campusId={campusId}
        campusName={campuses.find((c) => String(c.id) === String(campusId))?.name ?? (String(activeRole?.campusId) === String(campusId) ? activeRole?.campusName : undefined)}
        canBoth={canBoth}
        sessionId={sessionId}
        onClose={() => setEditing(null)}
        onSaved={(saved) => { reloadAll(); if (saved?.id) pickExam(saved.id) }}
      />

      <Dialog open={!!confirm} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Publish the result anyway?</DialogTitle>
            <DialogDescription>{confirm?.message} Students without marks show as “Pending” on their result.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirm(null)}>Wait</Button>
            <Button type="button" disabled={busy} onClick={() => move('published', true)}>Publish anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
