import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { FilePlus2, Printer } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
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
import { MONTH_NAMES, rupees } from '../utils/feeFormat'
import { listFeeHeadsService } from '../services/feeHeads.service'
import { getClassFeeSetupService, assignFeesToClassesService } from '../services/classFeeAssignment.service'
import { listAccountsService } from '@/modules/finance/services/finance.service'
import FamilyChallanSheet from '../components/FamilyChallanSheet'
import ChallanSheet from '../components/ChallanSheet'
import { usePrintJob } from '../components/FeePrint'
import { useFeeCards } from '../hooks/useFeeCards'
import SchoolGenerateDialog from '../components/SchoolGenerateDialog'
import { StatusBadge } from './FeeCollectPage'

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
  const list = useFeeQuery(`${campusId}|${sessionId}|${month}|${year}|${classKey}|${status}`,
    () => listFeeChallansService(campusId, {
      sessionId, month, year, limit: 100,
      ...(classGroupId ? { classGroupId } : {}), ...(sectionId ? { sectionId } : {}),
      ...(status !== 'all' ? { status } : {}),
    }))
  const settings = useFeeQuery(`${campusId}|settings`, () => getFeeSettingsService(campusId))
  const branding = useCampusPrintBranding(campusId)
  const { print, portal } = usePrintJob()
  // fee cards of the class / section picked below (none picked = the whole campus)
  const feeCards = useFeeCards(campusId)
  const [generating, setGenerating] = useState(false)

  const s = summary.data
  const rows = list.data?.data ?? []
  const years = [year - 1, year, year + 1]

  // Brothers / sisters on a family challan print together on one sheet; the rest one each.
  const printAll = () => {
    const live = rows.filter((c) => c.status !== 'cancelled')
    const families = new Map()
    for (const c of live) if (c.familyNo) families.set(c.familyNo, [...(families.get(c.familyNo) ?? []), c])
    // brothers / sisters at the other campus print on the same family sheet
    for (const o of list.data?.familyOthers ?? []) if (families.has(o.familyNo)) families.get(o.familyNo).push(o)
    const done = new Set()
    const sheets = []
    for (const c of live) {
      if (c.familyNo && families.get(c.familyNo).length > 1) {
        if (done.has(c.familyNo)) continue
        done.add(c.familyNo)
        sheets.push(<FamilyChallanSheet key={c.familyNo} challans={families.get(c.familyNo)} settings={settings.data?.settings} titleUrl={branding.titleUrl} />)
      } else {
        sheets.push(<ChallanSheet key={c.id} challan={c} settings={settings.data?.settings} titleUrl={branding.titleUrl} />)
      }
    }
    print(<>{sheets}</>, 'landscape')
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
        {classKey && <Button type="button" size="sm" variant="ghost" onClick={() => update({ class: null })}>All classes</Button>}
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={printAll} disabled={!rows.length || !settings.data}>
            <Printer className="mr-1.5 size-3.5" />Print {rows.length ? `(${rows.filter((c) => c.status !== 'cancelled').length})` : ''}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={feeCards.busy}
            title="The session's fees month by month, one card per student (design: Cards & certificates → Printouts)"
            onClick={() => feeCards.printFeeCards(print, { sessionId, ...(classGroupId ? { classGroupId } : {}), ...(sectionId ? { sectionId } : {}) })}>
            <Printer className="mr-1.5 size-3.5" />Fee cards{classKey ? '' : ' (whole campus)'}
          </Button>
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
          No challans for {MONTH_NAMES[month - 1]} {year}{classKey ? ' in this class' : ''}{status !== 'all' ? ' with this status' : ''}.
          {ability.can('create', 'FeeChallan') && status === 'all' && ' Use "Generate challans" to make them.'}
        </div>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Roll</th>
                <th className="px-3 py-2 font-medium">Student</th>
                <th className="px-3 py-2 font-medium">Class</th>
                <th className="px-3 py-2 font-medium">Challan</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 text-right font-medium">Paid</th>
                <th className="px-3 py-2 text-right font-medium">Balance</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{c.class?.classNo}</td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{c.student?.fullName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{c.student?.grNo}</p>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap"><RichText text={classLabelText(c.class?.className, c.class?.sectionName)} ordinal /></td>
                  <td className="px-3 py-2 font-mono text-xs">{c.challanNo}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupees(c.total)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupees(c.paid)}</td>
                  <td className={cn('px-3 py-2 text-right tabular-nums', c.balance > 0 && 'font-semibold text-red-600 dark:text-red-400')}>{rupees(c.balance)}</td>
                  <td className="px-3 py-2"><StatusBadge status={c.status} overdue={c.isOverdue} /></td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <Button type="button" size="xs" variant="ghost" disabled={!settings.data}
                        onClick={() => print(<ChallanSheet challan={c} settings={settings.data?.settings} titleUrl={branding.titleUrl} />, 'landscape')}>
                        <Printer className="size-3" />
                      </Button>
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

// Generate one month's challans: the classes, and the FEE HEADS charged this time with their
// amounts (set here; saved for those classes, so next month starts from them). Heads not ticked
// are not on this month's challans. Safe to run again: students who already have that month's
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
    setForm({ periods: [initialYear * 12 + initialMonth - 1], classIds: [], siblings: 'separate', heads: null, amounts: {}, touched: [] })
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
    setForm((f) => ({ ...f, heads: heads.filter((h) => (h.category === 'fees' && h.frequency !== 'yearly') || ownBy.get(h.id)?.charged).map((h) => h.id) }))
  }
  // one class picked: show its amounts
  const oneClass = form?.classIds.length === 1 ? form.classIds[0] : null
  const setupQ = useFeeQuery(open && oneClass ? `${campusId}|${sessionId}|fee-setup|${oneClass}|gen` : null,
    () => getClassFeeSetupService(campusId, oneClass, { sessionId }))
  const setupAmount = new Map(['fees', 'facilities', 'fines'].flatMap((c) => (setupQ.data?.setup?.[c] ?? []).map((x) => [x.feeHeadId, x.amount])))
  const [saving, setSaving] = useState(false)
  if (!form) return null

  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const toggleClass = (id) => set({ classIds: form.classIds.includes(id) ? form.classIds.filter((x) => x !== id) : [...form.classIds, id] })
  const toggleHead = (id) => set({ heads: (form.heads ?? []).includes(id) ? form.heads.filter((x) => x !== id) : [...(form.heads ?? []), id] })
  const amountShown = (h) => (form.touched.includes(h.id) ? form.amounts[h.id] ?? '' : oneClass && setupAmount.get(h.id) != null ? String(setupAmount.get(h.id)) : '')
  const setAmount = (h, v) => set({ amounts: { ...form.amounts, [h.id]: v }, touched: form.touched.includes(h.id) ? form.touched : [...form.touched, h.id], heads: (form.heads ?? []).includes(h.id) ? form.heads : [...(form.heads ?? []), h.id] })
  const allClasses = form.classIds.length === 0 || form.classIds.length === classes.length
  const picked = form.heads ?? []

  const submit = async () => {
    setSaving(true)
    const ids = allClasses ? classes.map((c) => c.id) : form.classIds
    // amounts typed here are saved for the chosen classes first
    const items = form.touched.map((id) => ({ feeHeadId: id, amount: form.amounts[id] === '' ? 0 : Number(form.amounts[id]) }))
    if (items.length) {
      const saved = await assignFeesToClassesService(campusId, { sessionId, classGroupIds: ids, items })
      if (!saved.success) { setSaving(false); toast.error(saved.message); return }
    }
    // several months: one after the other, oldest first (an unpaid earlier month is carried into the next)
    const r = { created: 0, skippedExisting: 0, skippedNoStructure: 0, carried: 0, siblings: { families: 0 } }
    const done = []
    for (const p of [...form.periods].sort((a, b) => a - b)) {
      const result = await generateFeeChallansService(campusId, {
        sessionId, month: (p % 12) + 1, year: Math.floor(p / 12),
        ...(allClasses ? {} : { classGroupIds: ids }),
        feeHeadIds: picked,
        siblings: form.siblings,
        ...(Array.isArray(form.banks) ? { bankAccountIds: form.banks } : {}),
      })
      if (!result.success) {
        setSaving(false)
        toast.error(`${periodText(p)}: ${result.message}${done.length ? ` (done: ${done.join(', ')})` : ''}`)
        if (done.length) onDone?.()
        return
      }
      done.push(periodText(p))
      for (const k of ['created', 'skippedExisting', 'skippedNoStructure', 'carried']) r[k] += result.data[k] || 0
      r.siblings.families += result.data.siblings?.families || 0
    }
    setSaving(false)
    toast.success((done.length > 1 ? `${done.join(', ')}: ` : '') + `${r.created} challan(s) made`
      + (r.skippedExisting ? ` · ${r.skippedExisting} already had one` : '')
      + (r.skippedNoStructure ? ` · ${r.skippedNoStructure} skipped (no amount for the chosen fee heads)` : '')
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
            Choose the classes and tick the fee heads to charge for the ticked months. Amounts typed here are saved for those classes.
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
                        <span className="block font-mono text-[11px] text-muted-foreground">A/C {a.accountNo || '—'}</span>
                      </span>
                    </label>
                  ))}
                  {Array.isArray(form.banks) && !form.banks.length && <p className="text-[11px] text-amber-700 dark:text-amber-400">No bank ticked: the challans will show no bank account.</p>}
                </div>
              )}
            </Field>
            <Field label="Brothers / sisters">
              <Select value={form.siblings} onValueChange={(v) => set({ siblings: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'family' ? 'One family challan' : 'A separate challan each')}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="separate">A separate challan each</SelectItem>
                  <SelectItem value="family">One family challan</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Fee heads to charge{oneClass ? ' (amounts of this class)' : form.classIds.length > 1 || allClasses ? ' (blank amount = each class keeps its own)' : ''}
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
                        {ownBy.get(h.id)?.students > 0 && <span className="block text-[11px] text-muted-foreground">{ownBy.get(h.id).students} student(s) have their own amount</span>}
                      </span>
                      <Input type="number" min="0" step="any" className="h-7 w-28 text-right" placeholder="Rs"
                        value={amountShown(h)} onChange={(e) => setAmount(h, e.target.value)} />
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
