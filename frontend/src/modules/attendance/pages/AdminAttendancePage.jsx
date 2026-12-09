import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { ChevronLeft, ChevronRight, FileBarChart, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { parseLocalDate, toLocalDateString } from '@/lib/dateUtils'
import { nonWorkingReason } from '@/lib/workingDays'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useAttendanceSections } from '../hooks/useAttendanceSections'
import { timeOf } from '../utils/attendanceStatus'
import AdminClassRegister from '../components/AdminClassRegister'
import AbsenteesList from '../components/AbsenteesList'

const ZERO = { present: 0, absent: 0, late: 0, leave: 0 }
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

// The office's daily attendance: which classes submitted, the day's totals, each class's register
// (absent students highlighted, reason, parent numbers) and the list of absent students.
// Super Admin / School Admin: "Both campuses" (each campus in its own block, totals of both on top)
// or one campus. State in the URL: date (missing = today), campus, tab, class (+ ccampus: the
// campus of the open class while both campuses are shown).
export default function AdminAttendancePage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const scope = useCampusScope({ allowAll: true, defaultAll: true })
  const { activeSession } = useSessionContext()
  const sessionId = activeSession?.id
  const today = toLocalDateString()
  const date = isDay(params.get('date')) ? params.get('date') : today
  const tab = params.get('tab') === 'absentees' ? 'absentees' : 'classes'
  const openSection = Number(params.get('class')) || null
  const openCampus = scope.isAll ? Number(params.get('ccampus')) || null : scope.campusId
  const [reload, setReload] = useState(0)
  const [summaries, setSummaries] = useState({}) // campusId -> summary (both campuses view)
  const onSummary = useCallback((id, sum) => setSummaries((m) => ({ ...m, [id]: sum })), [])

  const update = (changes, replace = false) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v == null || v === '') next.delete(k)
      else next.set(k, String(v))
    }
    setParams(next, { replace })
  }
  const goTo = (d) => update({ date: d === today ? null : d }, true)
  const shift = (days) => {
    const d = parseLocalDate(date)
    d.setDate(d.getDate() + days)
    goTo(toLocalDateString(d))
  }
  const holiday = nonWorkingReason(date)
  const campusList = scope.isAll ? scope.campuses : []
  const shown = campusList.map((c) => summaries[c.id]).filter((x) => x && x.date === date)
  const all = shown.length ? sumUp(shown) : null

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Attendance</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Taken and submitted by each class&apos;s form master</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CampusFilter scope={scope} onChange={(v) => { scope.setCampus(v); update({ campus: v, class: null, ccampus: null }) }} />
          <div className="flex items-center gap-1">
            <Button type="button" variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label="Previous day">
              <ChevronLeft className="size-4" />
            </Button>
            <Input
              type="date" value={date} max={today}
              onChange={(e) => e.target.value && goTo(e.target.value)}
              className="h-8 w-40" aria-label="Date"
            />
            <Button type="button" variant="outline" size="icon-sm" onClick={() => shift(1)} disabled={date >= today} aria-label="Next day">
              <ChevronRight className="size-4" />
            </Button>
            {date !== today && <Button type="button" variant="ghost" size="sm" onClick={() => goTo(today)}>Today</Button>}
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setReload((n) => n + 1)}>
            <RefreshCw className="mr-1.5 size-3.5" />Refresh
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => navigate('/portal/attendance/reports')}>
            <FileBarChart className="mr-1.5 size-3.5" />Reports
          </Button>
        </div>
      </div>
      {holiday && <p className="-mt-3 text-xs text-amber-600">This day falls on {holiday}.</p>}

      {!scope.value ? (
        <p className="text-sm text-muted-foreground">Choose a campus.</p>
      ) : openSection && openCampus ? (
        <div className="space-y-2">
          {scope.isAll && <p className="text-sm font-medium text-muted-foreground">{scope.campusName(openCampus)}</p>}
          <AdminClassRegister
            key={`${openCampus}-${openSection}-${date}`}
            campusId={openCampus}
            sectionId={openSection}
            date={date}
            onBack={() => update({ class: null, ccampus: null })}
            onChanged={() => setReload((n) => n + 1)}
          />
        </div>
      ) : scope.isAll ? (
        <>
          {/* Both campuses: the totals of both, then each campus's own block */}
          {all ? <DaySummary sum={all} /> : <Skeleton className="h-16 w-full rounded-xl" />}
          <DayTabs tab={tab} sum={all} onTab={(t) => update({ tab: t === 'classes' ? null : t })} />
          {campusList.map((c) => (
            <section key={c.id} className="space-y-3">
              <h2 className="flex flex-wrap items-baseline gap-x-3 text-lg font-semibold">
                {c.name}
                {summaries[c.id]?.date === date && (
                  <span className="text-sm font-normal text-muted-foreground">
                    {summaries[c.id].submitted} / {summaries[c.id].classes} classes submitted · {summaries[c.id].totals.absent} absent
                  </span>
                )}
              </h2>
              <CampusDay
                campusId={c.id} sessionId={sessionId} date={date} tab={tab} reload={reload}
                onSummary={onSummary}
                onOpen={(sectionId) => update({ ccampus: c.id, class: sectionId })}
              />
            </section>
          ))}
        </>
      ) : (
        <CampusDay
          key={scope.campusId}
          campusId={scope.campusId} sessionId={sessionId} date={date} tab={tab} reload={reload} withSummary
          onTab={(t) => update({ tab: t === 'classes' ? null : t })}
          onOpen={(sectionId) => update({ class: sectionId })}
        />
      )}
    </div>
  )
}

const summaryOf = (sections, date) => {
  const submitted = sections.filter((s) => s.registerStatus === 'submitted')
  const totals = submitted.reduce((t, s) => ({
    present: t.present + (s.breakdown?.present ?? 0),
    absent: t.absent + (s.breakdown?.absent ?? 0),
    late: t.late + (s.breakdown?.late ?? 0),
    leave: t.leave + (s.breakdown?.leave ?? 0),
  }), ZERO)
  return { date, classes: sections.length, submitted: submitted.length, pending: sections.length - submitted.length, totals, submittedKey: submitted.map((s) => `${s.sectionId}:${s.submittedAt}`).join(',') }
}
const sumUp = (list) => list.reduce((a, b) => ({
  classes: a.classes + b.classes,
  submitted: a.submitted + b.submitted,
  pending: a.pending + b.pending,
  totals: { present: a.totals.present + b.totals.present, absent: a.totals.absent + b.totals.absent, late: a.totals.late + b.totals.late, leave: a.totals.leave + b.totals.leave },
}))

function DaySummary({ sum }) {
  const { totals } = sum
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      <Stat label="Classes submitted" value={`${sum.submitted} / ${sum.classes}`} />
      <Stat label="Absent" value={totals.absent} tone={totals.absent ? 'red' : null} />
      <Stat label="Late" value={totals.late} tone={totals.late ? 'amber' : null} />
      <Stat label="On leave" value={totals.leave} tone={totals.leave ? 'blue' : null} />
      <Stat label="Present" value={totals.present} />
      <Stat label="Not submitted" value={sum.pending} tone={sum.pending ? 'amber' : null} />
    </div>
  )
}

function DayTabs({ tab, sum, onTab }) {
  const away = sum ? sum.totals.absent + sum.totals.late + sum.totals.leave : null
  return (
    <div className="flex items-center gap-1 border-b border-border">
      {[
        { value: 'classes', label: 'Classes' },
        { value: 'absentees', label: `Absent students${away === null ? '' : ` (${away})`}` },
      ].map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onTab(t.value)}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm',
            tab === t.value ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

// One campus's day: its classes (cards) or its absent students. withSummary = the single-campus
// page (its own totals and tabs); otherwise the totals go up through onSummary.
function CampusDay({ campusId, sessionId, date, tab, reload, withSummary, onTab, onOpen, onSummary }) {
  const { sections, loading, error, fetchMySections } = useAttendanceSections(campusId)
  useEffect(() => {
    if (campusId && sessionId) fetchMySections(sessionId, date)
  }, [campusId, sessionId, date, reload, fetchMySections])
  const sum = summaryOf(sections, date)
  const ready = !loading && !error
  useEffect(() => {
    if (ready && onSummary) onSummary(campusId, sum)
  }, [ready, sum.submittedKey, sum.classes, date]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {withSummary && <DaySummary sum={sum} />}
      {withSummary && <DayTabs tab={tab} sum={sum} onTab={onTab} />}
      {tab === 'absentees' ? (
        <AbsenteesList campusId={campusId} sessionId={sessionId} date={date} reloadKey={`${sum.submittedKey}|${reload}`} />
      ) : loading && sections.length === 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
        </div>
      ) : error ? (
        <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
      ) : sections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
          No classes in this session.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sections.map((s) => <ClassCard key={s.sectionId} section={s} onOpen={() => onOpen(s.sectionId)} />)}
        </div>
      )}
    </>
  )
}

const TONES = {
  red: 'text-red-600 dark:text-red-400',
  amber: 'text-amber-600 dark:text-amber-400',
  blue: 'text-blue-600 dark:text-blue-400',
}

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('text-xl font-bold', tone && TONES[tone])}>{value}</p>
    </div>
  )
}

function ClassCard({ section, onOpen }) {
  const b = section.breakdown ?? ZERO
  const status = section.registerStatus
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-accent/30"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-base font-semibold">
          <RichText text={classLabelText(section.className, section.sectionName)} ordinal />
        </span>
        {status === 'submitted' ? (
          <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
            Submitted {timeOf(section.submittedAt)}
          </span>
        ) : status === 'draft' ? (
          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            In progress
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Not taken</span>
        )}
      </div>
      <p className="truncate text-xs text-muted-foreground">
        Form master: {section.formMasterNames?.length ? section.formMasterNames.join(', ') : 'none (no Period 1 teacher)'}
      </p>
      {status === 'submitted' ? (
        <p className="text-sm">
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">{b.present}</span> present ·{' '}
          <span className={cn('font-semibold', b.absent && 'text-red-600 dark:text-red-400')}>{b.absent}</span> absent ·{' '}
          <span className="font-semibold">{b.late}</span> late · <span className="font-semibold">{b.leave}</span> leave
        </p>
      ) : status === 'draft' ? (
        <p className="text-sm text-muted-foreground">{section.recordCount ?? 0} of {section.enrolledCount} marked, not submitted</p>
      ) : (
        <p className="text-sm text-muted-foreground">{section.enrolledCount} students</p>
      )}
    </button>
  )
}
