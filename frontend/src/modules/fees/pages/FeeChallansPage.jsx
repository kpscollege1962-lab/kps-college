import { Fragment, useEffect, useState } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { FilePlus2, Printer, Search, X } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Input } from '@/components/ui/input'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText, classNameText } from '@/modules/homework/utils/labels'
import { useClasses } from '@/modules/classes/hooks/useClasses'
import { useCampusPrintBranding } from '@/modules/timetable/hooks/useCampusPrintBranding'
import { useFeeQuery } from '../hooks/useFeeQuery'
import {
  feeMonthSummaryService, listFeeChallansService, generateFeeChallansService, getFeeSettingsService, studentFeeSummaryService,
} from '../services/feeOffice.service'
import { MONTH_NAMES, rupees, siblingsBody } from '../utils/feeFormat'
import { listFeeHeadsService } from '../services/feeHeads.service'
import { listAccountsService } from '@/modules/finance/services/finance.service'
import ChallanPrintMenu from '../components/ChallanPrintMenu'
import { onlyPart, partLabel, slicesFor } from '../utils/challanParts'
import FamilyChallanSheet from '../components/FamilyChallanSheet'
import { usePrintJob } from '../components/FeePrint'
import { useFeeCards } from '../hooks/useFeeCards'
import { useFeePrintouts } from '../hooks/useFeePrintouts'
import SchoolGenerateDialog from '../components/SchoolGenerateDialog'
import { StatusBadge } from './FeeCollectPage'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Unpaid / part paid' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'paid', label: 'Paid' },
  { value: 'carried', label: 'Carried forward' },
  { value: 'cancelled', label: 'Cancelled' },
]

// Fees → Challans: one month at a time. Summary per class, the challans (filter by class /
// status), generate the month's challans (whole campus or one class) and print them.
// URL: month, year, class (classGroupId-sectionId), status.
export default function FeeChallansPage() {
  const ctx = useOutletContext()
  if (ctx.campusId === 'all') return <SchoolChallans sessionId={ctx.sessionId} campuses={ctx.campuses ?? []} />
  return <CampusChallans campusId={ctx.campusId} sessionId={ctx.sessionId} campusQuery={ctx.campusQuery} />
}

// "Both campuses": the month / year / status filters and one Generate for the school, then each
// campus's summary and challans (printed on its own letterhead).
function SchoolChallans({ sessionId, campuses }) {
  const ability = useAbility(AbilityContext)
  const [params, setParams] = useSearchParams()
  const now = new Date()
  const month = Number(params.get('month')) || now.getMonth() + 1
  const year = Number(params.get('year')) || now.getFullYear()
  const status = params.get('status') || 'all'
  const [generating, setGenerating] = useState(false)
  const [stamp, setStamp] = useState(0)
  const update = (changes) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v == null || v === '' || v === 'all') next.delete(k)
      else next.set(k, String(v))
    }
    next.set('campus', 'all')
    setParams(next, { replace: true })
  }
  const years = [year - 1, year, year + 1]
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Month">
          <Select value={String(month)} onValueChange={(v) => update({ month: v })}>
            <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => MONTH_NAMES[Number(v) - 1]}</SelectValue></SelectTrigger>
            <SelectContent>{MONTH_NAMES.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Year">
          <Select value={String(year)} onValueChange={(v) => update({ year: v })}>
            <SelectTrigger className="h-8 w-24"><SelectValue>{(v) => v}</SelectValue></SelectTrigger>
            <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Status">
          <Select value={status} onValueChange={(v) => update({ status: v })}>
            <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => STATUS_FILTERS.find((f) => f.value === v)?.label}</SelectValue></SelectTrigger>
            <SelectContent>{STATUS_FILTERS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <ChallanSearch value={params.get('q') || ''} onChange={(v) => update({ q: v })} />
        {ability.can('create', 'FeeChallan') && (
          <Button type="button" size="sm" className="ml-auto" onClick={() => setGenerating(true)}>
            <FilePlus2 className="mr-1.5 size-3.5" />Generate challans: both campuses
          </Button>
        )}
      </div>
      {campuses.map((c) => (
        <section key={`${c.id}-${stamp}`} className="space-y-3 rounded-2xl border border-border p-3">
          <CampusChallans campusId={c.id} sessionId={sessionId} campusQuery={`?campus=${c.id}`} school={{ name: c.name }} />
        </section>
      ))}
      <SchoolGenerateDialog open={generating} onOpenChange={setGenerating} campuses={campuses} sessionId={sessionId}
        month={month} year={year} onDone={() => setStamp((n) => n + 1)} />
    </div>
  )
}

// One campus's month: summary, challans, print, fee cards and (alone) Generate. `school` = shown
// inside "Both campuses" (campus heading instead of the filters; Generate is the school's).
function CampusChallans({ campusId, sessionId, campusQuery, school = null }) {
  const ability = useAbility(AbilityContext)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const now = new Date()
  const month = Number(params.get('month')) || now.getMonth() + 1
  const year = Number(params.get('year')) || now.getFullYear()
  const status = params.get('status') || 'all'
  // challan group: 'main' = main fee challans, a name = that group's challans (Transport …), all
  const group = params.get('group') || 'all'
  // student: name, GR No, father's name or challan no
  const q = (params.get('q') || '').trim()

  const update = (changes) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v == null || v === '' || v === 'all') next.delete(k)
      else next.set(k, String(v))
    }
    setParams(next, { replace: true })
  }

  const summary = useFeeQuery(`${campusId}|${sessionId}|${month}|${year}`,
    () => feeMonthSummaryService(campusId, { sessionId, month, year }))
  // the picked class (classGroupId-sectionId); in "Both campuses" only the campus it belongs to filters by it
  const wantedClass = params.get('class') || ''
  const classKey = !school || summary.data?.rows?.some((r) => `${r.classGroupId}-${r.sectionId}` === wantedClass) ? wantedClass : ''
  const [classGroupId, sectionId] = classKey.split('-').map(Number)
  const list = useFeeQuery(`${campusId}|${sessionId}|${month}|${year}|${classKey}|${status}|${group}|${q}`,
    () => listFeeChallansService(campusId, {
      sessionId, month, year, limit: 100,
      ...(classGroupId ? { classGroupId } : {}), ...(sectionId ? { sectionId } : {}),
      ...(status !== 'all' ? { status } : {}),
      ...(group !== 'all' ? { group } : {}),
      ...(q ? { search: q } : {}),
    }))
  // the campus's challan groups (fee heads "Printed on"), for the filter
  const headsQ = useFeeQuery(`${campusId}|heads-groups`, () => listFeeHeadsService(campusId, { limit: 100 }))
  const groups = [...new Set((headsQ.data?.data ?? []).map((h) => h.challan_group).filter(Boolean))].sort()
  const settings = useFeeQuery(`${campusId}|settings`, () => getFeeSettingsService(campusId))
  const branding = useCampusPrintBranding(campusId)
  const { print, portal } = usePrintJob()
  // fee cards of the class / section picked below (none picked = the whole campus)
  const feeCards = useFeeCards(campusId)
  const printouts = useFeePrintouts(campusId)
  const [generating, setGenerating] = useState(false)
  // Ticked students (enrollment ids) and classes ("classGroupId-sectionId") for printing. They stay
  // ticked while the class / month / status filter changes; another campus or session starts empty.
  const scopeKey = `${campusId}|${sessionId}`
  const [ticks, setTicks] = useState({ key: scopeKey, students: new Set(), classes: new Set() })
  const ticked = ticks.key === scopeKey ? ticks : { key: scopeKey, students: new Set(), classes: new Set() }
  const tick = (kind, ids, on) => {
    const next = new Set(ticked[kind])
    for (const id of ids) if (on) next.add(id); else next.delete(id)
    setTicks({ ...ticked, [kind]: next })
  }
  const anyTicked = ticked.students.size + ticked.classes.size > 0
  const tickedText = [
    ticked.classes.size && `${ticked.classes.size} class${ticked.classes.size > 1 ? 'es' : ''}`,
    ticked.students.size && `${ticked.students.size} student${ticked.students.size > 1 ? 's' : ''}`,
  ].filter(Boolean).join(' + ')
  const printTickedCards = () => {
    const jobs = [...ticked.classes].map((k) => {
      const [cg, sec] = k.split('-').map(Number)
      return { sessionId, classGroupId: cg, ...(sec ? { sectionId: sec } : {}) }
    })
    const ids = [...ticked.students]
    for (let i = 0; i < ids.length; i += 400) jobs.push({ sessionId, enrollmentIds: ids.slice(i, i + 400).join(',') })
    feeCards.printFeeCards(print, jobs)
  }

  const s = summary.data
  const rows = list.data?.data ?? []
  const sort = useTableSort(rows, {
    roll: (c) => c.class?.classNo, name: (c) => c.student?.fullName, cls: (c) => `${c.class?.className ?? ''} ${c.class?.sectionName ?? ''}`,
    no: (c) => c.challanNo, total: (c) => c.total, paid: (c) => c.paid, balance: (c) => c.balance, status: (c) => (c.isOverdue ? 'overdue' : c.status),
  })
  const years = [year - 1, year, year + 1]

  // Brothers / sisters on a family challan print together on one sheet; the rest one each.
  // variant: 'bank' (3 copies) | 'cash' (school copy + fee card), from the print menu
  // with ':split' (Individual) every challan becomes its category slips first (Fees / Facilities / Fines)
  const printAll = async (variant) => {
    const live = slicesFor(rows.filter((c) => c.status !== 'cancelled'), variant)
    if (!live.length) {
      toast.error(onlyPart(variant) ? `None of the challans listed has a ${partLabel(onlyPart(variant))} slip` : 'Nothing to print')
      return
    }
    // a family sheet per family number AND challan group (the family's Transport challans apart)
    const famKey = (c) => (c.familyNo ? `${c.familyNo}|${c.group || ''}` : null)
    const families = new Map()
    for (const c of live) if (c.familyNo) families.set(famKey(c), [...(families.get(famKey(c)) ?? []), c])
    // brothers / sisters at the other campus print on the same family sheet
    for (const o of slicesFor(list.data?.familyOthers ?? [], variant)) if (families.has(famKey(o))) families.get(famKey(o)).push(o)
    // a challan design with the student's fee card: load the cards of the single challans first
    let feeCards = null
    try {
      feeCards = await printouts.loadFeeCards(live.filter((c) => !(c.familyNo && families.get(famKey(c)).length > 1)), variant)
    } catch (err) {
      toast.error(err?.message || 'Could not load the fee cards')
      return
    }
    // the single challans go to the printer as ONE block, so a design smaller than A4 fits as many
    // on a page as it can (two cash challans + fee card on one A4, like "Fee cards"); the family
    // sheets follow, each on its own page
    const singles = live.filter((c) => !(c.familyNo && families.get(famKey(c)).length > 1))
    const done = new Set()
    const familySheets = []
    for (const c of live) {
      if (!(c.familyNo && families.get(famKey(c)).length > 1) || done.has(famKey(c))) continue
      done.add(famKey(c))
      const sheet = <FamilyChallanSheet challans={families.get(famKey(c))} settings={settings.data?.settings} titleUrl={branding.titleUrl} />
      // a chosen challan design prints without page margins: keep the family sheet's own margin
      familySheets.push(printouts.designedFor(variant) ? <div key={famKey(c)} style={{ padding: '8mm' }}>{sheet}</div> : <Fragment key={famKey(c)}>{sheet}</Fragment>)
    }
    print(<>
      {singles.length > 0 && printouts.challans(singles, settings.data?.settings, branding.titleUrl, feeCards, variant)}
      {familySheets}
    </>, 'landscape')
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex flex-wrap items-end gap-2">
        {school ? <h2 className="self-center text-base font-semibold">{school.name}</h2> : (<>
        <Field label="Month">
          <Select value={String(month)} onValueChange={(v) => update({ month: v })}>
            <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => MONTH_NAMES[Number(v) - 1]}</SelectValue></SelectTrigger>
            <SelectContent>{MONTH_NAMES.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Year">
          <Select value={String(year)} onValueChange={(v) => update({ year: v })}>
            <SelectTrigger className="h-8 w-24"><SelectValue>{(v) => v}</SelectValue></SelectTrigger>
            <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Status">
          <Select value={status} onValueChange={(v) => update({ status: v })}>
            <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => STATUS_FILTERS.find((f) => f.value === v)?.label}</SelectValue></SelectTrigger>
            <SelectContent>{STATUS_FILTERS.map((f) => <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        </>)}
        {(groups.length > 0 || group !== 'all') && (
          <Field label="Challans">
            <Select value={group} onValueChange={(v) => update({ group: v })}>
              <SelectTrigger className="h-8 w-44"><SelectValue>{(v) => (v === 'all' ? 'All challans' : v === 'main' ? 'Main fee challans' : `${v} challans`)}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All challans</SelectItem>
                <SelectItem value="main">Main fee challans</SelectItem>
                {[...new Set([...groups, ...(group !== 'all' && group !== 'main' ? [group] : [])])].map((g) => <SelectItem key={g} value={g}>{g} challans</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        )}
        {!school && <ChallanSearch value={params.get('q') || ''} onChange={(v) => update({ q: v })} />}
        {classKey && <Button type="button" size="sm" variant="ghost" onClick={() => update({ class: null })}>All classes</Button>}
        <div className="ml-auto flex gap-2">
          <ChallanPrintMenu usual={printouts.defaultVariant} onPrint={printAll} disabled={!rows.length || !settings.data}
            label={`Print ${rows.length ? `(${rows.filter((c) => c.status !== 'cancelled').length})` : ''}`} />
          <Button type="button" size="sm" variant="outline" disabled={feeCards.busy}
            title="The session's fees month by month, one card per student (design: Cards & certificates → Printouts)"
            onClick={() => (anyTicked
              ? printTickedCards()
              : feeCards.printFeeCards(print, { sessionId, ...(classGroupId ? { classGroupId } : {}), ...(sectionId ? { sectionId } : {}) }))}>
            <Printer className="mr-1.5 size-3.5" />Fee cards {anyTicked ? `(ticked: ${tickedText})` : classKey ? '(this class)' : '(whole campus)'}
          </Button>
          {anyTicked && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setTicks({ key: scopeKey, students: new Set(), classes: new Set() })}>Clear ticks</Button>
          )}
          {!school && ability.can('create', 'FeeChallan') && (
            <Button type="button" size="sm" onClick={() => setGenerating(true)}>
              <FilePlus2 className="mr-1.5 size-3.5" />Generate challans
            </Button>
          )}
        </div>
      </div>

      {/* Month summary */}
      {summary.error && <Alert variant="destructive"><AlertDescription>{summary.error}</AlertDescription></Alert>}
      {s && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label={`Challans · ${s.period}`} value={s.totals.challans} sub={`${s.totals.paid} paid · ${s.totals.partial} part · ${s.totals.unpaid} unpaid`} />
          <Stat label="Billed this month" value={rupees(s.totals.billed)} sub={s.totals.arrears ? `+ ${rupees(s.totals.arrears)} arrears brought in` : null} />
          <Stat label="Collected on them" value={rupees(s.totals.collected)} tone="green" />
          <Stat label="Still owed" value={rupees(s.totals.outstanding)} tone={s.totals.outstanding ? 'red' : null} />
        </div>
      )}
      {s && s.rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="w-8 py-2 pl-3">
                  <Checkbox aria-label="Tick every class for fee cards"
                    checked={s.rows.every((r) => ticked.classes.has(`${r.classGroupId}-${r.sectionId}`))}
                    onCheckedChange={(on) => tick('classes', s.rows.map((r) => `${r.classGroupId}-${r.sectionId}`), on)} />
                </th>
                <th className="px-3 py-2 font-medium">Class</th>
                <th className="px-3 py-2 text-right font-medium">Challans</th>
                <th className="px-3 py-2 text-right font-medium">Billed</th>
                <th className="px-3 py-2 text-right font-medium">Collected</th>
                <th className="px-3 py-2 text-right font-medium">Owed</th>
                <th className="px-3 py-2 font-medium">Paid / part / unpaid</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {s.rows.map((r) => {
                const key = `${r.classGroupId}-${r.sectionId}`
                return (
                  <tr key={key} onClick={() => update({ class: classKey === key ? null : key })}
                    className={cn('cursor-pointer hover:bg-accent/30', classKey === key && 'bg-accent/50')}>
                    <td className="w-8 py-2 pl-3" onClick={(e) => e.stopPropagation()}>
                      <Checkbox aria-label="Tick this class for fee cards" checked={ticked.classes.has(key)} onCheckedChange={(on) => tick('classes', [key], on)} />
                    </td>
                    <td className="px-3 py-2 font-medium"><RichText text={classLabelText(r.className, r.sectionName)} ordinal /></td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.challans}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupees(r.billed)}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{rupees(r.collected)}</td>
                    <td className={cn('px-3 py-2 text-right tabular-nums', r.outstanding && 'text-red-600 dark:text-red-400')}>{rupees(r.outstanding)}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{r.paid} / {r.partial} / {r.unpaid}{r.carried ? ` · ${r.carried} carried` : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Challans */}
      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
          {group !== 'all' && group !== 'main' ? (
            <>
              No {group} challans for {MONTH_NAMES[month - 1]} {year}{classKey ? ' in this class' : ''}.
              <span className="mt-1 block text-xs">
                Challans made before &quot;{group}&quot; got its own challan keep it on the main fee challan. Separate {group} challans come with the months generated from now on.
              </span>
            </>
          ) : (
            <>
              No challans for {MONTH_NAMES[month - 1]} {year}{classKey ? ' in this class' : ''}{status !== 'all' ? ' with this status' : ''}{q ? ` for "${q}"` : ''}.
              {ability.can('create', 'FeeChallan') && status === 'all' && group === 'all' && !q && ' Use "Generate challans" to make them.'}
            </>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="w-8 py-2 pl-3">
                  <Checkbox aria-label="Tick every student shown for fee cards"
                    checked={rows.every((c) => ticked.students.has(c.enrollmentId))}
                    onCheckedChange={(on) => tick('students', rows.map((c) => c.enrollmentId), on)} />
                </th>
                <SortHead sort={sort} k="roll" className="px-3 py-2 font-medium">Roll</SortHead>
                <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
                <SortHead sort={sort} k="cls" className="px-3 py-2 font-medium">Class</SortHead>
                <SortHead sort={sort} k="no" className="px-3 py-2 font-medium">Challan</SortHead>
                <SortHead sort={sort} k="total" className="px-3 py-2 text-right font-medium">Total</SortHead>
                <SortHead sort={sort} k="paid" className="px-3 py-2 text-right font-medium">Paid</SortHead>
                <SortHead sort={sort} k="balance" className="px-3 py-2 text-right font-medium">Balance</SortHead>
                <SortHead sort={sort} k="status" className="px-3 py-2 font-medium">Status</SortHead>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((c) => (
                <tr key={c.id}>
                  <td className="w-8 py-2 pl-3">
                    <Checkbox aria-label={`Tick ${c.student?.fullName} for fee cards`} checked={ticked.students.has(c.enrollmentId)} onCheckedChange={(on) => tick('students', [c.enrollmentId], on)} />
                  </td>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{c.class?.classNo}</td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{c.student?.fullName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{c.student?.grNo}</p>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap"><RichText text={classLabelText(c.class?.className, c.class?.sectionName)} ordinal /></td>
                  <td className="px-3 py-2 font-mono text-xs">{c.challanNo}{c.group && <span className="ml-1 rounded bg-sky-100 px-1 py-0.5 font-sans text-[10px] text-sky-800 dark:bg-sky-950 dark:text-sky-200">{c.group}</span>}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupees(c.total)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupees(c.paid)}</td>
                  <td className={cn('px-3 py-2 text-right tabular-nums', c.balance > 0 && 'font-semibold text-red-600 dark:text-red-400')}>{rupees(c.balance)}</td>
                  <td className="px-3 py-2"><StatusBadge status={c.status} overdue={c.isOverdue} /></td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <ChallanPrintMenu size="xs" variant="ghost" usual={printouts.defaultVariant} disabled={!settings.data}
                        onPrint={async (v) => {
                          const node = await printouts.challanOrFamily(c, settings.data?.settings, branding.titleUrl, v, sessionId)
                          if (node) print(node, 'landscape')
                        }} />
                      <Button type="button" size="xs" variant="outline" onClick={() => navigate(`/portal/fees/collect${campusQuery || '?'}${campusQuery ? '&' : ''}student=${c.enrollmentId}`)}>Open</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.data?.total > rows.length && (
            <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
              Showing {rows.length} of {list.data.total}. Pick a class above to see the rest.
            </p>
          )}
        </div>
      )}

      <GenerateDialog
        open={generating}
        onOpenChange={setGenerating}
        campusId={campusId}
        sessionId={sessionId}
        month={month}
        year={year}
        onDone={() => { summary.reload(); list.reload() }}
      />
      {portal}
    </div>
  )
}

function Field({ label, children }) {
  return <div className="space-y-1"><Label className="text-xs text-muted-foreground">{label}</Label>{children}</div>
}

function Stat({ label, value, sub, tone }) {
  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn('text-lg font-bold', tone === 'red' && 'text-red-600 dark:text-red-400', tone === 'green' && 'text-emerald-700 dark:text-emerald-400')}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  )
}

// Generate one month's challans: the classes, and the FEE HEADS charged this time (ticks only:
// the amounts always come from Fee setup and Fees → Student fees). Heads not ticked are not on
// this month's challans. Safe to run again: students who already have that month's
// challan are skipped.
// p = year * 12 + month index → "Dec 2026"
const periodText = (p) => `${MONTH_NAMES[p % 12].slice(0, 3)} ${Math.floor(p / 12)}`

function GenerateDialog({ open, onOpenChange, campusId, sessionId, month: initialMonth, year: initialYear, onDone }) {
  const { classes, fetchClasses } = useClasses(campusId, sessionId)
  useEffect(() => { if (open && campusId && sessionId) fetchClasses() }, [open, campusId, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps
  const headsQ = useFeeQuery(open ? `${campusId}|heads-active` : null, () => listFeeHeadsService(campusId, { isActive: true, limit: 100 }))
  const heads = headsQ.data?.data ?? []
  // bank accounts the parents deposit into (printed on these challans)
  const banksQ = useFeeQuery(open ? `${campusId}|fin-accounts` : null, () => listAccountsService(campusId))
  const bankAccounts = (banksQ.data?.accounts ?? []).filter((a) => a.type === 'bank' && a.isActive)
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const openKey = open ? `${initialMonth}-${initialYear}` : null
  if (openKey && formFor !== openKey) {
    setFormFor(openKey)
    setForm({ periods: [initialYear * 12 + initialMonth - 1], classIds: [], siblings: 'separate', heads: null, separate: true })
  }
  if (!open && formFor !== null) setFormFor(null)
  // ticked heads: monthly "fees" heads by default
  // banks ticked by default: those marked "Print on fee challans" in Cash & bank, else the default bank
  if (form && form.banks === undefined && banksQ.data) {
    const marked = bankAccounts.filter((a) => a.onChallan)
    setForm((f) => ({ ...f, banks: (marked.length ? marked : bankAccounts.slice(0, 1)).map((a) => a.id) }))
  }
  // Student fees: heads some students have their own amount for (transport by route...) are ticked too
  const ownQ = useFeeQuery(open ? `${campusId}|${sessionId}|student-fees-summary` : null, () => studentFeeSummaryService(campusId, { sessionId }))
  const ownBy = new Map((ownQ.data?.heads ?? []).map((x) => [x.feeHeadId, x]))
  if (form && !form.heads && heads.length && (ownQ.data || ownQ.error)) {
    setForm((f) => ({ ...f, heads: heads.filter((h) => (h.category === 'fees' && h.frequency === 'monthly') || ownBy.get(h.id)?.charged).map((h) => h.id) }))
  }
  const [saving, setSaving] = useState(false)
  if (!form) return null

  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const toggleClass = (id) => set({ classIds: form.classIds.includes(id) ? form.classIds.filter((x) => x !== id) : [...form.classIds, id] })
  const toggleHead = (id) => set({ heads: (form.heads ?? []).includes(id) ? form.heads.filter((x) => x !== id) : [...(form.heads ?? []), id] })
  const allClasses = form.classIds.length === 0 || form.classIds.length === classes.length
  const picked = form.heads ?? []

  const submit = async () => {
    setSaving(true)
    const ids = allClasses ? classes.map((c) => c.id) : form.classIds
    // several months: one after the other, oldest first (an unpaid earlier month is carried into the next)
    const r = { created: 0, skippedExisting: 0, skippedNoStructure: 0, skippedClosed: 0, carried: 0, siblings: { families: 0 }, byGroup: {} }
    const done = []
    for (const p of [...form.periods].sort((a, b) => a - b)) {
      const result = await generateFeeChallansService(campusId, {
        sessionId, month: (p % 12) + 1, year: Math.floor(p / 12),
        ...(allClasses ? {} : { classGroupIds: ids }),
        feeHeadIds: picked,
        separate: false, // one challan per student; the print splits it (Combined / Individual)
        ...siblingsBody(form.siblings),
        ...(Array.isArray(form.banks) ? { bankAccountIds: form.banks } : {}),
      })
      if (!result.success) {
        setSaving(false)
        toast.error(`${periodText(p)}: ${result.message}${done.length ? ` (done: ${done.join(', ')})` : ''}`)
        if (done.length) onDone?.()
        return
      }
      done.push(periodText(p))
      for (const k of ['created', 'skippedExisting', 'skippedNoStructure', 'skippedClosed', 'carried']) r[k] += result.data[k] || 0
      for (const [g, n] of Object.entries(result.data.byGroup ?? {})) r.byGroup[g] = (r.byGroup[g] ?? 0) + n
      r.siblings.families += result.data.siblings?.families || 0
    }
    setSaving(false)
    toast.success((done.length > 1 ? `${done.join(', ')}: ` : '') + `${r.created} challan(s) made`
      + (Object.keys(r.byGroup).length > 1 ? ` (${Object.entries(r.byGroup).map(([g, n]) => `${g} ${n}`).join(', ')})` : '')
      + (r.skippedExisting ? ` · ${r.skippedExisting} already had one` : '')
      + (r.skippedNoStructure ? ` · ${r.skippedNoStructure} skipped (no amount for the chosen fee heads)` : '')
      + (r.skippedClosed ? ` · ${r.skippedClosed} skipped (fee account closed)` : '')
      + (r.carried ? ` · ${r.carried} earlier unpaid challan(s) carried in as arrears` : '')
      + (r.siblings?.families ? ` · ${r.siblings.families} family challan(s)` : ''))
    onOpenChange(false)
    onDone?.()
  }

  // month chips: 3 months back to 9 ahead of the page's month, "Dec 2026"
  const base = initialYear * 12 + initialMonth - 1
  const periodOptions = Array.from({ length: 13 }, (_, i) => base - 3 + i)
  const togglePeriod = (p) => set({ periods: form.periods.includes(p) ? form.periods.filter((x) => x !== p) : [...form.periods, p] })
  const chosen = [...form.periods].sort((a, b) => a - b)
  const CAT = { fees: 'Fees', facilities: 'Facilities', fines: 'Fines' }
  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Generate challans</DialogTitle>
          <DialogDescription>
            Choose the classes and tick the fee heads to charge for the ticked months. The amounts come from Fee setup and each student's own amounts.
            Unpaid earlier challans are carried in as arrears; students who already have a month&apos;s challan are skipped for that month.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-[13rem_1fr]">
          <div className="space-y-3">
            <Field label="Months (tick one or more)">
              <div className="flex flex-wrap gap-1.5">
                {periodOptions.map((p) => {
                  const on = form.periods.includes(p)
                  return (
                    <button
                      key={p} type="button" onClick={() => togglePeriod(p)}
                      className={`rounded-md border px-2 py-1 text-xs ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted'}`}
                    >{periodText(p)}</button>
                  )
                })}
              </div>
            </Field>
            <Field label="Classes">
              <div className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-border p-2 text-sm">
                <label className="flex items-center gap-2 font-medium">
                  <Checkbox checked={allClasses} onCheckedChange={() => set({ classIds: [] })} />Whole campus
                </label>
                {classes.map((c) => (
                  <label key={c.id} className="flex items-center gap-2">
                    <Checkbox checked={!allClasses && form.classIds.includes(c.id)} onCheckedChange={() => toggleClass(c.id)} />
                    <RichText text={classNameText(c.name)} ordinal />
                  </label>
                ))}
              </div>
            </Field>
            <Field label="Bank account on the challans (parents deposit here)">
              {banksQ.loading && <Skeleton className="h-10 w-full" />}
              {banksQ.data && !bankAccounts.length && (
                <p className="rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground">
                  No bank account yet: add one in Accounts / finance → Cash &amp; bank. These challans will show no bank.
                </p>
              )}
              {bankAccounts.length > 0 && (
                <div className="space-y-1 rounded-lg border border-border p-2 text-sm">
                  {bankAccounts.map((a) => (
                    <label key={a.id} className="flex items-start gap-2">
                      <Checkbox className="mt-0.5" checked={(form.banks ?? []).includes(a.id)}
                        onCheckedChange={() => set({ banks: (form.banks ?? []).includes(a.id) ? form.banks.filter((x) => x !== a.id) : [...(form.banks ?? []), a.id] })} />
                      <span className="leading-tight">
                        {a.bankName || a.name}{a.bankName && a.name && a.name !== a.bankName ? `, ${a.name}` : ''}
                        <span className="block font-mono text-[11px] text-muted-foreground">A/C {a.accountNo || '—'}{a.shared ? <span className="ml-1.5 font-sans">· for all campuses</span> : null}</span>
                      </span>
                    </label>
                  ))}
                  {Array.isArray(form.banks) && !form.banks.length && <p className="text-[11px] text-amber-700 dark:text-amber-400">No bank ticked: the challans will show no bank account.</p>}
                </div>
              )}
            </Field>
            <Field label="Brothers / sisters">
              <Select value={form.siblings} onValueChange={(v) => set({ siblings: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'father' ? 'One family challan: by father' : v === 'guardian' ? 'One family challan: by guardian' : 'A separate challan each')}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="separate">A separate challan each</SelectItem>
                  <SelectItem value="father">One family challan: by father (same father CNIC + name)</SelectItem>
                  <SelectItem value="guardian">One family challan: by guardian (same guardian / phone)</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Fee heads to charge this time <span className="font-normal">(amounts as set in Fee setup and Student fees)</span>
            </p>
            {headsQ.loading && <Skeleton className="h-40 w-full" />}
            <div className="divide-y divide-border rounded-lg border border-border">
              {['fees', 'facilities', 'fines'].map((cat) => heads.filter((h) => h.category === cat).length > 0 && (
                <div key={cat} className="px-3 py-2">
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{CAT[cat]}</p>
                  {heads.filter((h) => h.category === cat).map((h) => (
                    <div key={h.id} className="flex items-center gap-2 py-0.5 text-sm">
                      <Checkbox checked={picked.includes(h.id)} onCheckedChange={() => toggleHead(h.id)} />
                      <span className="flex-1">
                        {h.name}{h.frequency === 'yearly' && <span className="ml-1 text-[11px] text-muted-foreground">(once a year)</span>}
                        {h.frequency === 'once' && <span className="ml-1 text-[11px] text-muted-foreground">(one time)</span>}
                        {ownBy.get(h.id)?.students > 0 && <span className="block text-[11px] text-muted-foreground">{ownBy.get(h.id).students} student(s) have their own amount</span>}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={saving || !picked.length || !form.periods.length || (!allClasses && !form.classIds.length)}>
            {saving ? 'Generating…' : chosen.length === 1 ? `Generate ${periodText(chosen[0])}` : `Generate ${chosen.length} months`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// Student filter: name, GR No, father's name or challan no; the list follows after a short pause
function ChallanSearch({ value, onChange }) {
  const [typed, setTyped] = useState(value)
  const [shown, setShown] = useState(value)
  if (value !== shown) { setShown(value); setTyped(value) }
  useEffect(() => {
    if (typed.trim() === value.trim()) return undefined
    const t = setTimeout(() => onChange(typed.trim()), 400)
    return () => clearTimeout(t)
  }, [typed, value, onChange])
  return (
    <Field label="Student">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-8 w-60 pl-7 pr-7" placeholder="Name, GR No, father or challan no" value={typed}
          onChange={(e) => setTyped(e.target.value)} aria-label="Student: name, GR No, father's name or challan no" />
        {typed && (
          <button type="button" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            onClick={() => { setTyped(''); onChange('') }} aria-label="Clear the student filter">
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </Field>
  )
}
