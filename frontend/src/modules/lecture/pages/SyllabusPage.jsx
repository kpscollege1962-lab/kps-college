import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ChevronRight, ListChecks, Printer } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useFeeCampus } from '@/modules/fees/hooks/useFeeCampus'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import SyllabusEditor, { ProgressBar } from '../components/SyllabusEditor'
import { SyllabusPrint } from '../components/LecturePrint'
import { syllabusListService, syllabusService, syllabusClassService } from '../services/lecture.service'
import { STATUS } from '../utils/syllabusFormat'

const LEVELS = [
  { value: 'pre_primary', label: 'Pre-Primary' }, { value: 'primary', label: 'Primary' }, { value: 'middle', label: 'Middle' },
  { value: 'secondary', label: 'Secondary' }, { value: 'higher_secondary', label: 'Higher Secondary' },
]
const STATUS_FILTERS = [
  { value: 'all', label: 'Every status' },
  { value: 'none', label: 'Not written yet' },
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Waiting for approval' },
  { value: 'approved', label: 'Approved' },
  { value: 'behind', label: 'Behind schedule' },
]
const ALL = 'all'

// Lecture → Syllabus. The yearly plan of every class + subject (teachers: their own): chapters by
// month, approval by the office, progress from the lecture record and "done" ticks. Print per class.
export default function SyllabusPage() {
  const [params, setParams] = useSearchParams()
  const { activeSession } = useSessionContext()
  const { campusId, canPick, campuses, pickCampus } = useFeeCampus()
  const [stamp, setStamp] = useState(0)
  const list = useFeeQuery(campusId ? `${campusId}|syllabus-list|${stamp}` : null, () => syllabusListService(campusId))
  const printer = usePrintJob()
  const branding = useSheetBranding(campusId)
  const campusName = campuses.find((c) => c.id === campusId)?.name

  const level = params.get('level') ?? ALL
  const classId = params.get('class') ?? ALL
  const subjectId = params.get('subject') ?? ALL
  const status = params.get('status') ?? ALL
  const open = params.get('open') // `${classGroupId}-${subjectId}`
  const setParam = (patch) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === '' || v === ALL) next.delete(k)
      else next.set(k, String(v))
    }
    setParams(next, { replace: !('open' in patch) })
  }

  const [openCg, openSubj] = open ? open.split('-').map(Number) : [null, null]
  const one = useFeeQuery(campusId && open ? `${campusId}|syllabus|${open}` : null, () => syllabusService(campusId, openCg, openSubj))

  const rows = list.data?.rows ?? []
  const classes = [...new Map(rows.map((r) => [r.classGroupId, { id: r.classGroupId, name: r.className, academicLevel: r.academicLevel }])).values()]
  const levels = LEVELS.filter((l) => classes.some((c) => c.academicLevel === l.value))
  const subjects = [...new Map(rows.map((r) => [r.subjectId, { id: r.subjectId, name: r.subjectName }])).values()].sort((a, b) => a.name.localeCompare(b.name))
  const shown = rows.filter((r) => (level === ALL || r.academicLevel === level)
    && (classId === ALL || String(r.classGroupId) === classId)
    && (subjectId === ALL || String(r.subjectId) === subjectId)
    && (status === ALL
      || (status === 'none' && !r.plan)
      || (status === 'behind' && r.plan?.summary.behind > 0)
      || r.plan?.status === status))
  const byClass = []
  for (const r of shown) {
    const last = byClass[byClass.length - 1]
    if (last && last.classGroupId === r.classGroupId) last.rows.push(r)
    else byClass.push({ classGroupId: r.classGroupId, className: r.className, rows: [r] })
  }
  const written = rows.filter((r) => r.plan).length
  const approved = rows.filter((r) => r.plan?.status === 'approved').length
  const waiting = rows.filter((r) => r.plan?.status === 'submitted').length

  const printClass = async (classGroupId, className) => {
    const r = await syllabusClassService(campusId, classGroupId)
    if (!r.success) { toast.error(r.message); return }
    if (!r.data.rows.length) { toast.error('No syllabus is written for this class yet'); return }
    printer.print(<SyllabusPrint className={className} rows={r.data.rows} titleUrl={branding.titleUrl} campusName={campusName} caption={activeSession?.name} />)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Syllabus</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            The year&apos;s plan for every class and subject: which chapters in which months{activeSession ? ` · ${activeSession.name}` : ''}
          </p>
        </div>
        {canPick && campuses.length > 0 && (
          <Select value={campusId ? String(campusId) : ''} onValueChange={(v) => pickCampus(v)}>
            <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => campuses.find((c) => String(c.id) === v)?.name ?? 'Campus'}</SelectValue></SelectTrigger>
            <SelectContent>{campuses.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>

      {open ? (
        one.loading ? <Skeleton className="h-96 w-full rounded-2xl" />
          : one.error ? (
            <div className="space-y-2">
              <p className="text-sm text-destructive">{one.error}</p>
              <Button variant="outline" onClick={() => setParam({ open: null })}>All syllabi</Button>
            </div>
          ) : one.data && (
            <SyllabusEditor
              key={open}
              campusId={campusId}
              data={one.data}
              onChanged={(d) => { one.setData(d); setStamp((n) => n + 1) }}
              onBack={() => setParam({ open: null })}
              onPrint={() => printer.print(
                <SyllabusPrint
                  className={one.data.classGroup.name}
                  rows={[{ subject: one.data.subject, teachers: one.data.teachers, plan: one.data.plan }]}
                  titleUrl={branding.titleUrl}
                  campusName={campusName}
                  caption={activeSession?.name}
                />,
              )}
            />
          )
      ) : (
        <>
          {rows.length > 0 && (
            <div className="grid gap-2 sm:grid-cols-4">
              <Stat label="Class subjects" value={rows.length} />
              <Stat label="Written" value={written} />
              <Stat label="Waiting for approval" value={waiting} tone={waiting ? 'sky' : null} />
              <Stat label="Approved" value={approved} tone="emerald" />
            </div>
          )}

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
                {classes.filter((c) => level === ALL || c.academicLevel === level).map((c) => <SelectItem key={c.id} value={String(c.id)}><RichText text={classNameText(c.name)} ordinal /></SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={subjectId} onValueChange={(v) => setParam({ subject: v })}>
              <SelectTrigger className="h-8 w-40"><SelectValue>{(v) => (v === ALL ? 'All subjects' : subjects.find((s) => String(s.id) === v)?.name ?? 'Subject')}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All subjects</SelectItem>
                {subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={(v) => setParam({ status: v })}>
              <SelectTrigger className="h-8 w-48"><SelectValue>{(v) => STATUS_FILTERS.find((s) => s.value === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>{STATUS_FILTERS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {list.loading ? <Skeleton className="h-64 w-full rounded-2xl" />
            : list.error ? <p className="text-sm text-destructive">{list.error}</p>
              : !shown.length ? (
                <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
                  {rows.length ? 'Nothing matches these filters.' : 'No class and subject in the timetable yet (teachers see the classes they teach).'}
                </div>
              ) : (
                <div className="space-y-3">
                  {byClass.map((g) => (
                    <section key={g.classGroupId} className="overflow-hidden rounded-2xl border border-border bg-card">
                      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2">
                        <h2 className="font-semibold"><RichText text={classNameText(g.className)} ordinal /></h2>
                        <Button size="sm" variant="ghost" onClick={() => printClass(g.classGroupId, g.className)}><Printer className="size-4" /> Print class syllabus</Button>
                      </div>
                      <div className="divide-y divide-border">
                        {g.rows.map((r) => (
                          <button
                            key={r.key}
                            type="button"
                            onClick={() => setParam({ open: r.key })}
                            className="grid w-full grid-cols-1 items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/40 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto_minmax(0,1.3fr)_auto]"
                          >
                            <span className="min-w-0 truncate font-medium">{r.subjectName}</span>
                            <span className="min-w-0 truncate text-xs text-muted-foreground">{r.teachers.map((t) => t.name).join(', ')}</span>
                            <span className={cn('w-fit rounded-full px-2 py-0.5 text-xs font-medium', r.plan ? STATUS[r.plan.status].cls : 'bg-muted text-muted-foreground')}>
                              {r.plan ? STATUS[r.plan.status].label : 'Not written'}
                            </span>
                            <span className="min-w-0">{r.plan?.summary.total ? <ProgressBar summary={r.plan.summary} compact /> : <span className="text-xs text-muted-foreground">{r.plan ? 'No chapters' : ''}</span>}</span>
                            <ChevronRight className="hidden size-4 text-muted-foreground sm:block" />
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
        </>
      )}
      {printer.portal}
    </div>
  )
}

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-xl font-bold tabular-nums', tone === 'emerald' && 'text-emerald-700 dark:text-emerald-400', tone === 'sky' && 'text-sky-700 dark:text-sky-400')}>
        <ListChecks className="mr-1 inline size-4 opacity-40" />{value}
      </p>
    </div>
  )
}
