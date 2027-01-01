import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { ArrowRight, ArrowRightLeft, Copy, GraduationCap, Printer, Search, TrendingUp } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { SortHead } from '@/components/ui/sort-head'
import { useTableSort } from '@/hooks/useTableSort'
import { cn } from '@/lib/utils'
import ReportTitle from '@/components/print/ReportTitle'
import { useCampusScope } from '@/shells/portal/hooks/useCampusScope'
import CampusFilter from '@/shells/portal/components/CampusFilter'
import { useSessionContext } from '@/shells/portal/hooks/useSessionContext'
import { useSheetBranding } from '@/modules/homework/hooks/useSheetBranding'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { cloneClassesService } from '@/modules/classes/services/classes.service'
import { usePromotion } from '../hooks/usePromotion'
import MoveUpDialog from '../components/MoveUpDialog'
import MoveRuleDialog from '../components/MoveRuleDialog'

const SHOW = [
  { value: 'all', label: 'Every student' },
  { value: 'promote', label: 'Going up' },
  { value: 'stay', label: 'Staying in the class' },
  { value: 'noResult', label: 'No result (marks missing)' },
  { value: 'passed_out', label: 'Passing out' },
  { value: 'changed', label: 'Class changed later' },
]
const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`)
const classText = (c, s) => [c, s].filter(Boolean).join(' ')
// "3rd EAGLE · Male Campus" when the student goes to another campus
const placeText = (c, s, campus) => [classText(c, s), campus].filter(Boolean).join(' · ')
// what the row shows / prints: the plan before "Promote students", the outcome after it
const stateOf = (row) => (row.done ? row.done.outcome : row.plan)
const matches = (row, show) => {
  if (show === 'all') return true
  if (show === 'noResult') return row.noResult
  if (show === 'changed') return Boolean(row.done?.changed)
  const st = stateOf(row)
  if (show === 'promote') return st === 'promote' || st === 'promoted'
  if (show === 'stay') return st === 'stay' || st === 'stayed'
  return st === show
}

// Academics → Promotion: after the final exam result, one percentage for every class.
export default function PromotionPage() {
  const scope = useCampusScope()
  const { activeSession } = useSessionContext()
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold"><TrendingUp className="size-5" />Promotion</h1>
          <p className="text-sm text-muted-foreground">
            After the final exam result: students at or above the promotion percentage go up to the next class of the next session, the rest stay in their class.
          </p>
        </div>
        <CampusFilter scope={scope} />
      </div>
      {scope.campusId && activeSession?.id
        ? <PromotionBody key={`${scope.campusId}-${activeSession.id}`} campusId={scope.campusId} sessionId={activeSession.id} />
        : <Skeleton className="h-40 w-full" />}
    </div>
  )
}

function PromotionBody({ campusId, sessionId }) {
  const ability = useAbility(AbilityContext)
  const canManage = ability.can('manage', 'Promotion')
  const canCopyClasses = ability.can('create', 'ClassGroup')
  const [examId, setExamId] = useState(null)
  const [percent, setPercent] = useState(null) // the percentage applied to the list
  const [typed, setDraft] = useState(null) // null = the percentage in use
  const [show, setShow] = useState('all')
  const [classFilter, setClassFilter] = useState('all') // 'all' | classGroupId: the classes shown
  // classes NOT promoted now (client, 31 Dec 2026): unticked = they stay in this session for now
  const [skip, setSkip] = useState(() => new Set())
  const [q, setQ] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [moving, setMoving] = useState(null) // { row, cls }
  const [ruleOpen, setRuleOpen] = useState(false)
  const { data, loading, error, reload, promote, moveUp, saveMoveRule } = usePromotion(campusId, sessionId, { examId, percent })
  const branding = useSheetBranding(campusId)
  const { print, portal } = usePrintJob()

  const draft = typed ?? String(data?.percent ?? '')

  const counts = data?.counts
  const next = data?.nextSession
  const done = counts?.done ?? 0
  // classes with students still to promote, and the ones ticked to promote now
  const openClasses = useMemo(() => (data?.classes ?? []).filter((c) => c.rows.some((r) => !r.done)), [data])
  const ticked = useMemo(() => openClasses.filter((c) => !skip.has(c.classGroupId)), [openClasses, skip])
  const allWaiting = counts?.waiting ?? 0
  // the figures of the ticked classes (what "Promote students" does)
  const now = useMemo(() => {
    const out = { promote: 0, stay: 0, passed_out: 0, noResult: 0, waiting: 0, moving: 0 }
    for (const c of ticked) {
      for (const r of c.rows) {
        if (r.done) continue
        out.waiting += 1
        out[r.plan] += 1
        if (r.noResult) out.noResult += 1
        if (r.away) out.moving += 1
      }
    }
    return out
  }, [ticked])
  const waiting = now.waiting
  const tickClass = (id, on) => setSkip((prev) => {
    const n = new Set(prev)
    if (on) n.delete(id); else n.add(id)
    return n
  })
  // ticked classes whose students have nowhere to go in the next one
  const missing = useMemo(() => {
    if (!data?.classes || !next) return []
    const out = new Set()
    for (const c of ticked) {
      for (const r of c.rows) {
        if (!r.done && r.missing) out.add(r.away ? r.missing : `${r.missing} at ${data.campus.name}`)
      }
    }
    return [...out]
  }, [data, next, ticked])

  const text = q.trim().toLowerCase()
  const blocks = useMemo(() => (data?.classes ?? []).filter((c) => classFilter === 'all' || String(c.classGroupId) === String(classFilter)).map((c) => ({
    ...c,
    shown: c.rows.filter((r) => matches(r, show) && (!text
      || String(r.student.fullName ?? '').toLowerCase().includes(text)
      || String(r.student.grNo ?? '').toLowerCase().includes(text))),
  })).filter((c) => c.shown.length), [data, show, text, classFilter])

  const applyPercent = () => {
    const n = Number(draft)
    if (draft === '' || Number.isNaN(n) || n < 0 || n > 100) { toast.error('Type a percentage from 0 to 100'); return }
    setPercent(n)
  }

  const copyClasses = async () => {
    setBusy(true)
    const r = await cloneClassesService(campusId, { sourceSessionId: data.session.id, targetSessionId: next.id })
    setBusy(false)
    if (r.success) { toast.success(`Classes of ${data.session.name} copied into ${next.name}`); reload() }
    else toast.error(r.message)
  }

  const doPromote = async () => {
    setBusy(true)
    const r = await promote({ sessionId, examId: data.exam.id, percent: data.percent, classGroupIds: ticked.map((c) => c.classGroupId) })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    setConfirm(false)
    const d = r.data
    toast.success(`Promoted ${d.promoted} · stayed ${d.stayed}${d.passedOut ? ` · passed out ${d.passedOut}` : ''}${d.moved ? ` · ${d.moved} moved to ${d.movedTo}` : ''}`)
    if (d.skipped?.length) toast.warning(`Left alone (already enrolled in ${next.name}): ${d.skipped.join(', ')}`, { duration: 10000 })
    setPercent(null)
    setDraft(null)
    reload()
  }

  const saveMove = async (body) => {
    const r = await moveUp(moving.row.done.id, body)
    if (r.success) {
      toast.success(r.data?.outcome === 'passed_out'
        ? `${moving.row.student.fullName} is marked Passed out`
        : `${moving.row.student.fullName} moved to ${placeText(r.data.className, r.data.sectionName, r.data.campusName)}`)
      reload()
    }
    return r
  }

  const saveRule = async (body) => {
    const r = await saveMoveRule(body)
    if (r.success) { toast.success(r.message || 'Saved'); reload() }
    return r
  }
  const ruleBar = (
    <>
      <MoveRuleBar move={data?.move} campusName={data?.campus?.name} canManage={canManage} onChange={() => setRuleOpen(true)} />
      {ruleOpen && data?.move && (
        <MoveRuleDialog open onOpenChange={setRuleOpen} campusName={data.campus.name} move={data.move} onSave={saveRule} />
      )}
    </>
  )

  const printList = () => print(
    <div className="fee-page report-print space-y-2 text-black">
      <ReportTitle titleUrl={branding.titleUrl} branding={branding} campusName={data.campus.name} />
      <h2 className="text-base font-bold">
        Promotion list · {data.session.name}{next ? ` → ${next.name}` : ''} · {data.exam.name} · promotion at {data.percent}%
      </h2>
      {blocks.map((c) => <ClassTable key={c.classGroupId} cls={c} rows={c.shown} forPrint />)}
    </div>,
  )

  if (loading && !data) return <Skeleton className="h-60 w-full" />
  if (error) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
  if (!data) return null

  if (!data.exam) {
    return (
      <div className="space-y-4">
      {ruleBar}
      <Alert>
        <GraduationCap className="size-4" />
        <AlertDescription>
          Promotion opens when the final (annual) exam result of {data.session.name} at {data.campus.name} is published
          (Examination → Exams → Publish). No exam of this session is published yet.
        </AlertDescription>
      </Alert>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* exam, percentage, next session */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card px-3 py-2.5 print:hidden">
        <div className="space-y-1">
          <p className="text-[11px] text-muted-foreground">Final exam (result published)</p>
          <Select value={String(data.exam.id)} onValueChange={(v) => { setExamId(Number(v)); setPercent(null); setDraft(null) }}>
            <SelectTrigger className="h-8 w-64 text-sm">
              <SelectValue>{() => data.exam.name}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {data.exams.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); applyPercent() }}>
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">Promotion percentage (every class)</p>
            <div className="flex items-center gap-1">
              <Input type="number" min="0" max="100" step="0.5" className="h-8 w-24" value={draft}
                onChange={(e) => setDraft(e.target.value)} />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
          </div>
          <Button type="submit" size="sm" variant="outline" disabled={String(data.percent) === draft}>Apply</Button>
        </form>
        <p className="ml-auto text-sm">
          {next
            ? <>Promote <b>{data.session.name}</b> <ArrowRight className="inline size-3.5" /> <b>{next.name}</b></>
            : <span className="text-destructive">There is no session after {data.session.name}: add it in Academic sessions first.</span>}
        </p>
      </div>

      {ruleBar}

      {next && missing.length > 0 && waiting > 0 && (
        <Alert className="border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {data.nextClasses.length
                ? <>{next.name} has no {missing.join(', ')} yet: add {missing.length > 1 ? 'them' : 'it'} in Classes ({next.name}) before promoting.</>
                : <>{next.name} has no classes at {data.campus.name} yet. Copy the classes and sections of {data.session.name} first.</>}
            </span>
            {!data.nextClasses.length && canCopyClasses && (
              <Button size="sm" onClick={copyClasses} disabled={busy}>
                <Copy className="mr-1.5 size-3.5" />Copy the {data.session.name} classes into {next.name}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* figures */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Going up" value={counts.promote} tone="good"
          note={counts.moving ? `${data.percent}% or more · ${counts.moving} to ${data.move.toCampus?.name}` : `${data.percent}% or more`} />
        <Tile label="Staying in the class" value={counts.stay} tone="warn"
          note={counts.noResult ? `${counts.noResult} with no result (marks missing)` : `below ${data.percent}%`} />
        <Tile label="Passing out" value={counts.passed_out} note="last class, passed" />
        <Tile label="Done" value={done} note={allWaiting ? `${allWaiting} waiting` : 'everyone promoted'} />
      </div>

      {/* list tools + the button */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Select value={String(classFilter)} onValueChange={(v) => setClassFilter(v)}>
          <SelectTrigger className="h-8 w-44 text-sm">
            <SelectValue>{(v) => (v === 'all' ? 'All classes' : data.classes.find((c) => String(c.classGroupId) === v)?.className ?? 'Class')}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            {data.classes.map((c) => <SelectItem key={c.classGroupId} value={String(c.classGroupId)}>{c.className}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={show} onValueChange={setShow}>
          <SelectTrigger className="h-8 w-56 text-sm">
            <SelectValue>{() => SHOW.find((s) => s.value === show)?.label}</SelectValue>
          </SelectTrigger>
          <SelectContent>{SHOW.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
        </Select>
        <div className="relative">
          <Search className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input className="h-8 w-56 pl-7 text-sm" placeholder="Name or GR No" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button size="sm" variant="outline" onClick={printList} disabled={!blocks.length}>
          <Printer className="mr-1.5 size-3.5" />Print list
        </Button>
        {canManage && openClasses.length > 0 && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Promote now: {ticked.length} of {openClasses.length} class{openClasses.length === 1 ? '' : 'es'}
            </span>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSkip(new Set())} disabled={!skip.size}>Tick all</Button>
            <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setSkip(new Set(openClasses.map((c) => c.classGroupId)))} disabled={!ticked.length}>Untick all</Button>
            <Button size="sm" onClick={() => setConfirm(true)} disabled={!next || missing.length > 0 || loading || !waiting}>
              <TrendingUp className="mr-1.5 size-3.5" />Promote students ({waiting})
            </Button>
          </div>
        )}
      </div>

      {!blocks.length && <p className="py-8 text-center text-sm text-muted-foreground">No student matches.</p>}
      {blocks.map((c) => (
        <ClassTable key={c.classGroupId} cls={c} rows={c.shown} nextName={next?.name}
          onMove={canManage ? (row) => setMoving({ row, cls: c }) : null}
          tick={canManage && openClasses.includes(c) ? { on: !skip.has(c.classGroupId), set: (on) => tickClass(c.classGroupId, on), nextName: next?.name } : null} />
      ))}

      <Dialog open={confirm} onOpenChange={(v) => !busy && setConfirm(v)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Promote {waiting} students of {data.campus.name}?</DialogTitle>
            <DialogDescription>
              {data.exam.name}, promotion at {data.percent}%. Each student of {ticked.length === openClasses.length ? 'every class' : ticked.map((c) => c.className).join(', ')} is enrolled in {next?.name}:
            </DialogDescription>
          </DialogHeader>
          <ul className="space-y-1 text-sm">
            <li><b>{now.promote}</b> go up to the next class</li>
            {now.moving > 0 && <li><b>{now.moving}</b> of them are enrolled at <b>{data.move.toCampus?.name}</b> ({data.move.whoLabel.toLowerCase()} from {data.move.moveClassName})</li>}
            <li><b>{now.stay}</b> stay in their class{now.noResult ? <> (<b className="text-amber-700 dark:text-amber-400">{now.noResult}</b> of them have no result: their marks are missing)</> : null}</li>
            {now.passed_out > 0 && <li><b>{now.passed_out}</b> of the last class are marked Passed out</li>}
          </ul>
          {ticked.length < openClasses.length && (
            <p className="rounded-md bg-muted px-2 py-1.5 text-xs">
              Not ticked, staying in {data.session.name} for now: {openClasses.filter((c) => skip.has(c.classGroupId)).map((c) => c.className).join(', ')}. Promote them later from this page.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Nothing of {data.session.name} changes (marks, fees, attendance stay), except the Passed out mark. Fees, roll numbers and
            attendance start fresh in {next?.name}. A student who stays can be moved up later (re-exam, father's affidavit) here.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)} disabled={busy}>Cancel</Button>
            <Button onClick={doPromote} disabled={busy}>{busy ? 'Promoting…' : 'Promote students'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {moving && (
        <MoveUpDialog open onOpenChange={(v) => !v && setMoving(null)} row={moving.row} cls={moving.cls}
          nextClasses={data.nextClasses} moveClasses={data.moveClasses ?? []} nextSession={next} onSave={saveMove} />
      )}
      {portal}
    </div>
  )
}

// "Boys go to the Male Campus from 3rd (automatic)" + Change (Super Admin / School Admin)
function MoveRuleBar({ move, campusName, canManage, onChange }) {
  if (!move?.campuses?.length || (!move.set && !canManage)) return null
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm print:hidden">
      <ArrowRightLeft className="size-4 text-muted-foreground" />
      {move.set
        ? <span>
            <b>{move.whoLabel}</b> of {campusName} go to <b>{move.toCampus.name}</b> from{' '}
            <b>{move.moveClassName ?? 'its lowest class'}</b>{move.auto ? ' (automatic: its lowest class)' : ''}.
          </span>
        : <span className="text-muted-foreground">Nobody moves to another campus at promotion.</span>}
      {!move.ready && <span className="text-xs text-amber-700 dark:text-amber-400">Database step 72 is not run yet.</span>}
      {canManage && (
        <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" onClick={onChange} disabled={!move.ready}>
          {move.set ? 'Change' : 'Set up moving to another campus'}
        </Button>
      )}
    </div>
  )
}

function Tile({ label, value, note, tone }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-2xl font-semibold tabular-nums',
        tone === 'good' && 'text-emerald-700 dark:text-emerald-400',
        tone === 'warn' && 'text-amber-700 dark:text-amber-400')}>{value ?? 0}</p>
      {note && <p className="text-[11px] text-muted-foreground">{note}</p>}
    </div>
  )
}

// what happens to the student: the plan before "Promote students", the outcome after it
function Decision({ row, cls, nextName, forPrint }) {
  const d = row.done
  if (d) {
    const changed = d.changed
    const head = d.outcome === 'promoted'
      ? <span className="text-emerald-700 dark:text-emerald-400">Promoted → {placeText(d.to?.className, d.to?.sectionName, d.to?.campusName)}</span>
      : d.outcome === 'stayed'
        ? <span className="text-amber-700 dark:text-amber-400">Stayed in {classText(d.to?.className, d.to?.sectionName) || cls.className}</span>
        : <span className="text-sky-700 dark:text-sky-400">Passed out</span>
    return (
      <div>
        {head}
        {changed && (
          <p className={cn('text-[11px]', !forPrint && 'text-muted-foreground')}>
            {changed.reasonLabel}{changed.note ? `: ${changed.note}` : ''}{changed.by ? ` · ${changed.by}` : ''}
          </p>
        )}
      </div>
    )
  }
  if (row.plan === 'passed_out') return <span className="text-sky-700 dark:text-sky-400">Passes out</span>
  if (!row.target) return <span className="text-destructive">No {row.missing ?? (row.plan === 'promote' ? 'next class' : cls.className)} in {nextName ?? 'the next session'} yet</span>
  const where = placeText(row.target.className, row.target.sectionName, row.target.campusName)
  if (row.plan === 'promote') return <span className="text-emerald-700 dark:text-emerald-400">Goes up → {where}</span>
  return (
    <div>
      <span className="text-amber-700 dark:text-amber-400">Stays in {where}</span>
      {row.noResult && <p className="text-[11px] text-muted-foreground">no result: marks missing</p>}
    </div>
  )
}

function ClassTable({ cls, rows, nextName, onMove, forPrint, tick = null }) {
  const sort = useTableSort(rows, {
    no: (r) => r.classNo,
    gr: (r) => r.student.grNo,
    name: (r) => r.student.fullName,
    section: (r) => r.sectionName,
    pct: (r) => (r.done ? r.done.percent : r.percent),
    state: (r) => stateOf(r),
  })
  const s = forPrint ? null : sort
  const list = forPrint ? rows : sort.rows
  const th = 'px-2 py-1.5 text-left font-medium'
  const td = 'px-2 py-1.5 align-top'
  const up = cls.rows.filter((r) => ['promote', 'promoted'].includes(stateOf(r))).length
  const stay = cls.rows.filter((r) => ['stay', 'stayed'].includes(stateOf(r))).length
  const away = cls.rows.filter((r) => (r.done ? r.done.to?.campusName : r.away)).length
  const awayTo = cls.rows.find((r) => r.target?.campusName)?.target.campusName ?? cls.rows.find((r) => r.done?.to?.campusName)?.done.to.campusName
  return (
    <section className={cn(forPrint ? 'break-inside-avoid-page pt-2' : 'overflow-hidden rounded-xl border border-border bg-card')}>
      <header className={cn('flex flex-wrap items-baseline justify-between gap-2', forPrint ? 'pb-1' : 'border-b border-border px-3 py-2')}>
        <h3 className="font-semibold">
          {cls.className}{cls.last ? ' (last class)' : cls.upClass ? ` → ${cls.upClass.name}` : ''}
        </h3>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-muted-foreground">
            {cls.rows.length} students · {up} up · {stay} stay{away ? ` · ${away} to ${awayTo}` : ''}{!cls.hasResult ? ' · no result for this class yet' : ''}
          </p>
          {tick && !forPrint && (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium" title={tick.on ? `Goes to ${tick.nextName ?? 'the next session'} with "Promote students"` : 'Stays in this session for now'}>
              <Checkbox checked={tick.on} onCheckedChange={(v) => tick.set(Boolean(v))} />
              {tick.on ? 'Promote now' : 'Stays in this session for now'}
            </label>
          )}
        </div>
      </header>
      <div className="overflow-x-auto">
        <table className={cn('w-full text-sm', forPrint && 'border-collapse [&_td]:border [&_th]:border [&_td]:border-black/40 [&_th]:border-black/40')}>
          <thead className={cn(!forPrint && 'bg-muted/40 text-xs text-muted-foreground')}>
            <tr>
              <SortHead sort={s} k="no" className={cn(th, 'w-12')}>No.</SortHead>
              <SortHead sort={s} k="gr" className={th}>GR No</SortHead>
              <SortHead sort={s} k="name" className={th}>Student</SortHead>
              <SortHead sort={s} k="section" className={th}>Section</SortHead>
              <SortHead sort={s} k="pct" className={cn(th, 'text-right')}>Result %</SortHead>
              <SortHead sort={s} k="state" className={th}>Next session</SortHead>
              {onMove && !forPrint && <th className={th} />}
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.enrollmentId} className={cn(!forPrint && 'border-t border-border')}>
                <td className={cn(td, 'tabular-nums')}>{r.classNo ?? ''}</td>
                <td className={cn(td, 'tabular-nums')}>{r.student.grNo}</td>
                <td className={td}>
                  <span className="font-medium">{r.student.fullName}</span>
                  {r.student.fatherName && <span className={cn('block text-[11px]', !forPrint && 'text-muted-foreground')}>s/o {r.student.fatherName}</span>}
                </td>
                <td className={td}>{r.sectionName ?? ''}</td>
                <td className={cn(td, 'text-right tabular-nums')}>{pct(r.done ? r.done.percent : r.percent)}</td>
                <td className={td}><Decision row={r} cls={cls} nextName={nextName} forPrint={forPrint} /></td>
                {onMove && !forPrint && (
                  <td className={cn(td, 'text-right')}>
                    {r.done?.outcome === 'stayed' && (
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onMove(r)}>
                        {cls.last ? 'Pass out' : 'Change class'}
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
