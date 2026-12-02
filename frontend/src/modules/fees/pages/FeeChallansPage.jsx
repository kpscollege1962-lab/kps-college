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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useClasses } from '@/modules/classes/hooks/useClasses'
import { useCampusPrintBranding } from '@/modules/timetable/hooks/useCampusPrintBranding'
import { useFeeQuery } from '../hooks/useFeeQuery'
import {
  feeMonthSummaryService, listFeeChallansService, generateFeeChallansService, getFeeSettingsService,
} from '../services/feeOffice.service'
import { MONTH_NAMES, rupees } from '../utils/feeFormat'
import FamilyChallanSheet from '../components/FamilyChallanSheet'
import ChallanSheet from '../components/ChallanSheet'
import { usePrintJob } from '../components/FeePrint'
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
  const { campusId, sessionId, campusQuery } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const now = new Date()
  const month = Number(params.get('month')) || now.getMonth() + 1
  const year = Number(params.get('year')) || now.getFullYear()
  const classKey = params.get('class') || ''
  const status = params.get('status') || 'all'
  const [classGroupId, sectionId] = classKey.split('-').map(Number)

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
  const list = useFeeQuery(`${campusId}|${sessionId}|${month}|${year}|${classKey}|${status}`,
    () => listFeeChallansService(campusId, {
      sessionId, month, year, limit: 100,
      ...(classGroupId ? { classGroupId } : {}), ...(sectionId ? { sectionId } : {}),
      ...(status !== 'all' ? { status } : {}),
    }))
  const settings = useFeeQuery(`${campusId}|settings`, () => getFeeSettingsService(campusId))
  const branding = useCampusPrintBranding(campusId)
  const { print, portal } = usePrintJob()
  const [generating, setGenerating] = useState(false)

  const s = summary.data
  const rows = list.data?.data ?? []
  const years = [year - 1, year, year + 1]

  // Brothers / sisters on a family challan print together on one sheet; the rest one each.
  const printAll = () => {
    const live = rows.filter((c) => c.status !== 'cancelled')
    const families = new Map()
    for (const c of live) if (c.familyNo) families.set(c.familyNo, [...(families.get(c.familyNo) ?? []), c])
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
        {classKey && <Button type="button" size="sm" variant="ghost" onClick={() => update({ class: null })}>All classes</Button>}
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={printAll} disabled={!rows.length || !settings.data}>
            <Printer className="mr-1.5 size-3.5" />Print {rows.length ? `(${rows.filter((c) => c.status !== 'cancelled').length})` : ''}
          </Button>
          {ability.can('create', 'FeeChallan') && (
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

// Generate one month's challans for the whole campus or one class (safe to run again: students who
// already have that month's challan are skipped).
function GenerateDialog({ open, onOpenChange, campusId, sessionId, month: initialMonth, year: initialYear, onDone }) {
  const { classes, fetchClasses } = useClasses(campusId, sessionId)
  useEffect(() => { if (open && campusId && sessionId) fetchClasses() }, [open, campusId, sessionId]) // eslint-disable-line react-hooks/exhaustive-deps
  const [form, setForm] = useState({ month: initialMonth, year: initialYear, classGroupId: 'all', siblings: 'separate' })
  const [formFor, setFormFor] = useState(null)
  const openKey = open ? `${initialMonth}-${initialYear}` : null
  if (openKey && formFor !== openKey) {
    setFormFor(openKey)
    setForm({ month: initialMonth, year: initialYear, classGroupId: 'all', siblings: 'separate' })
  }
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    setSaving(true)
    const result = await generateFeeChallansService(campusId, {
      sessionId, month: form.month, year: form.year,
      ...(form.classGroupId !== 'all' ? { classGroupId: Number(form.classGroupId) } : {}),
      siblings: form.siblings,
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    const r = result.data
    toast.success(`${r.created} challan(s) made`
      + (r.skippedExisting ? ` · ${r.skippedExisting} already had one` : '')
      + (r.skippedNoStructure ? ` · ${r.skippedNoStructure} skipped (no fee set for their class)` : '')
      + (r.carried ? ` · ${r.carried} earlier unpaid challan(s) carried in as arrears` : '')
      + (r.siblings?.families ? ` · ${r.siblings.families} family challan(s)` : ''))
    onOpenChange(false)
    onDone?.()
  }

  const years = [initialYear - 1, initialYear, initialYear + 1]
  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Generate challans</DialogTitle>
          <DialogDescription>
            One challan per active student, from the fee amounts in Fee setup, with their concessions.
            Unpaid earlier challans are carried in as arrears (late fine first, if due). Students who
            already have this month&apos;s challan are skipped.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Month">
            <Select value={String(form.month)} onValueChange={(v) => setForm((f) => ({ ...f, month: Number(v) }))}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => MONTH_NAMES[Number(v) - 1]}</SelectValue></SelectTrigger>
              <SelectContent>{MONTH_NAMES.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Year">
            <Select value={String(form.year)} onValueChange={(v) => setForm((f) => ({ ...f, year: Number(v) }))}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => v}</SelectValue></SelectTrigger>
              <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="For">
              <Select value={String(form.classGroupId)} onValueChange={(v) => setForm((f) => ({ ...f, classGroupId: v }))}>
                <SelectTrigger className="w-full">
                  <SelectValue>{(v) => (v === 'all' ? 'Whole campus' : classes.find((c) => String(c.id) === v)?.name ?? 'Class')}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Whole campus</SelectItem>
                  {classes.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Brothers / sisters">
              <Select value={form.siblings} onValueChange={(v) => setForm((f) => ({ ...f, siblings: v }))}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'family' ? 'One family challan' : 'A separate challan each')}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="separate">A separate challan each</SelectItem>
                  <SelectItem value="family">One family challan</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={saving}>{saving ? 'Generating…' : `Generate ${MONTH_NAMES[form.month - 1]} ${form.year}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
