import { useFinanceAbility } from '../hooks/useFinanceAbility'
import CampusTag from '../components/CampusTag'
import { useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Banknote, Check, FilePlus2, Printer, RotateCcw, Ban } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import { usePrintJob } from '@/modules/fees/components/FeePrint'
import { useCampusPrintBranding } from '@/modules/timetable/hooks/useCampusPrintBranding'
import {
  listRunsService, getRunService, createRunService, runActionService, updatePayslipService, listAccountsService,
} from '../services/finance.service'
import { MONTH_NAMES, RUN_STATUS, rupees, longDate, sumLines } from '../utils/financeFormat'
import { Field, Pill, Stat, Empty } from '../components/Bits'
import { payslipsNode } from '../components/payslipPrint'
import { usePrintDesign } from '@/modules/cards/hooks/usePrintDesign'
import ReportTitle from '@/components/print/ReportTitle'

// Finance → Payroll: one payroll per month. Make it (a payslip for every staff member with a
// salary, advance instalments filled in), adjust unpaid days / bonus / advance recovery while it is a
// draft, approve it (locked), then pay it from an account (salaries leave the account; advances are
// marked recovered). The open payroll is in the URL (?run=).
export default function PayrollPage() {
  const { campusId } = useOutletContext()
  const ability = useFinanceAbility()
  const [params, setParams] = useSearchParams()
  const runId = Number(params.get('run')) || null
  // With "All campuses", a payroll opens on its own campus (it is changed there).
  const openRun = (id, runCampusId) => {
    const next = new URLSearchParams(params)
    if (id) next.set('run', String(id)); else next.delete('run')
    if (id && campusId === 'all' && runCampusId) next.set('campus', String(runCampusId))
    setParams(next)
  }
  const runs = useFeeQuery(`${campusId}|runs`, () => listRunsService(campusId))
  const [making, setMaking] = useState(false)

  if (runId) return <RunView campusId={campusId} runId={runId} onBack={() => { openRun(null); runs.reload() }} />

  const list = runs.data?.runs ?? []
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground">Payroll per month: draft → approved → paid.</p>
        {ability.can('create', 'Payroll') && <Button type="button" size="sm" onClick={() => setMaking(true)}><FilePlus2 className="mr-1.5 size-3.5" />Make payroll</Button>}
      </div>
      {runs.loading && <Skeleton className="h-40 w-full rounded-2xl" />}
      {runs.error && <Alert variant="destructive"><AlertDescription>{runs.error}</AlertDescription></Alert>}
      {runs.data && (list.length === 0 ? <Empty>No payroll yet. Set salaries in “Salaries &amp; advances”, then make this month’s payroll.</Empty> : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Month</th><th className="px-3 py-2 text-right font-medium">Staff</th>
                <th className="px-3 py-2 text-right font-medium">Gross</th><th className="px-3 py-2 text-right font-medium">Net pay</th>
                <th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.map((r) => (
                <tr key={r.id} className="cursor-pointer hover:bg-accent/30" onClick={() => openRun(r.id, r.campusId)}>
                  <td className="px-3 py-2 font-medium">{r.period}<CampusTag row={r} /></td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.totals?.staff}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rupees(r.totals?.gross)}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{rupees(r.totals?.net)}</td>
                  <td className="px-3 py-2"><Pill meta={RUN_STATUS[r.status]} />{r.paidDate && <span className="ml-2 text-xs text-muted-foreground">{longDate(r.paidDate)} · {r.accountName}</span>}</td>
                  <td className="px-3 py-2 text-right"><Button type="button" size="xs" variant="outline">Open</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {making && <MakeDialog campusId={campusId} onClose={() => setMaking(false)} onMade={(run) => { runs.reload(); openRun(run.id) }} />}
    </div>
  )
}

function MakeDialog({ campusId, onClose, onMade }) {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    setSaving(true)
    const r = await createRunService(campusId, { month, year })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`Payroll for ${MONTH_NAMES[month - 1]} ${year} made`)
    onClose()
    onMade(r.data.run)
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Make payroll</DialogTitle><DialogDescription>A payslip for every staff member who has a salary, with advance instalments.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Month">
            <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => MONTH_NAMES[Number(v) - 1]}</SelectValue></SelectTrigger>
              <SelectContent>{MONTH_NAMES.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Year"><Input type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(Number(e.target.value))} /></Field>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={saving}>{saving ? 'Making…' : 'Make payroll'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RunView({ campusId, runId, onBack }) {
  const ability = useFinanceAbility()
  const q = useFeeQuery(`${campusId}|run|${runId}`, () => getRunService(campusId, runId))
  const accounts = useFeeQuery(`${campusId}|accounts`, () => listAccountsService(campusId))
  const branding = useCampusPrintBranding(campusId)
  const { print, portal } = usePrintJob()
  const slipDesign = usePrintDesign(campusId, 'payslip')
  const [confirm, setConfirm] = useState(null) // 'approve' | 'reopen' | 'cancel'
  const [paying, setPaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = q.data?.run

  const act = async (action, body) => {
    setBusy(true)
    const r = await runActionService(campusId, runId, action, body)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return false }
    toast.success(r.message)
    q.setData(r.data)
    accounts.reload()
    return true
  }

  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>
  if (!run) return null
  const editable = run.status === 'draft' && ability.can('update', 'Payroll')

  const printSheet = () => print(
    <div className="fee-page report-print space-y-2 text-[10.5px] text-black">
      <ReportTitle titleUrl={branding.titleUrl} branding={branding} />
      <h2 className="text-base font-bold">Salary sheet · {run.period} · {RUN_STATUS[run.status].label}</h2>
      <table className="w-full border-collapse">
        <thead><tr>{['Staff', 'Basic', 'Allowances', 'Bonus', 'Gross', 'Deductions', 'Unpaid leave', 'Advance', 'Net', 'Signature'].map((h) => <th key={h} className="border border-black px-1 text-left">{h}</th>)}</tr></thead>
        <tbody>
          {run.payslips.map((p) => (
            <tr key={p.id}>
              <td className="border border-black px-1">{p.staffName}</td>
              <td className="border border-black px-1 text-right">{rupees(p.basic)}</td>
              <td className="border border-black px-1 text-right">{rupees(sumLines(p.allowances))}</td>
              <td className="border border-black px-1 text-right">{rupees(p.bonus)}</td>
              <td className="border border-black px-1 text-right">{rupees(p.gross)}</td>
              <td className="border border-black px-1 text-right">{rupees(sumLines(p.deductions))}</td>
              <td className="border border-black px-1 text-right">{rupees(p.unpaidDeduction)}</td>
              <td className="border border-black px-1 text-right">{rupees(p.advanceRecovery)}</td>
              <td className="border border-black px-1 text-right font-bold">{rupees(p.net)}</td>
              <td className="w-24 border border-black px-1" />
            </tr>
          ))}
          <tr className="font-bold"><td className="border border-black px-1">Total ({run.totals.staff})</td><td className="border border-black px-1" colSpan={3} /><td className="border border-black px-1 text-right">{rupees(run.totals.gross)}</td><td className="border border-black px-1" colSpan={3} /><td className="border border-black px-1 text-right">{rupees(run.totals.net)}</td><td className="border border-black px-1" /></tr>
        </tbody>
      </table>
    </div>,
  )
  const printSlips = (slips) => print(payslipsNode(slipDesign, slips, { period: run.period, status: run.status, titleUrl: branding.titleUrl }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="mr-1.5 size-4" />All payrolls</Button>
        <h2 className="text-lg font-semibold">Payroll · {run.period}</h2>
        <Pill meta={RUN_STATUS[run.status]} />
        {run.paidDate && <span className="text-xs text-muted-foreground">Paid {longDate(run.paidDate)} from {run.accountName}</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" onClick={printSheet}><Printer className="mr-1.5 size-3.5" />Salary sheet</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => printSlips(run.payslips)}><Printer className="mr-1.5 size-3.5" />All payslips</Button>
          {run.status === 'draft' && ability.can('approve', 'Payroll') && <Button type="button" size="sm" onClick={() => setConfirm('approve')} disabled={busy}><Check className="mr-1.5 size-3.5" />Approve</Button>}
          {run.status === 'approved' && ability.can('approve', 'Payroll') && <Button type="button" size="sm" variant="outline" onClick={() => setConfirm('reopen')} disabled={busy}><RotateCcw className="mr-1.5 size-3.5" />Back to draft</Button>}
          {run.status === 'approved' && ability.can('pay', 'Payroll') && <Button type="button" size="sm" onClick={() => setPaying(true)} disabled={busy}><Banknote className="mr-1.5 size-3.5" />Pay salaries</Button>}
          {['draft', 'approved'].includes(run.status) && ability.can('cancel', 'Payroll') && <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => setConfirm('cancel')} disabled={busy}><Ban className="mr-1.5 size-3.5" />Cancel</Button>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Staff" value={run.totals.staff} />
        <Stat label="Gross" value={rupees(run.totals.gross)} />
        <Stat label="Deductions" value={rupees(run.totals.deductions)} sub={run.totals.advanceRecovery ? `incl. ${rupees(run.totals.advanceRecovery)} advances` : null} />
        <Stat label="Net pay" value={rupees(run.totals.net)} tone="green" />
      </div>
      {editable && <p className="text-xs text-muted-foreground">Draft: change unpaid days, bonus or advance recovery and press Save on the row. Approve when it is right.</p>}

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-3 py-2 font-medium">Staff</th>
              <th className="px-3 py-2 text-right font-medium">Basic + allow.</th>
              <th className="px-3 py-2 text-right font-medium">Bonus</th>
              <th className="px-3 py-2 text-right font-medium">Unpaid days</th>
              <th className="px-3 py-2 text-right font-medium">Advance</th>
              <th className="px-3 py-2 text-right font-medium">Deductions</th>
              <th className="px-3 py-2 text-right font-medium">Net</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {run.payslips.map((p) => <SlipRow key={`${p.id}-${p.net}`} slip={p} editable={editable} campusId={campusId} onSaved={(data) => q.setData(data)} onPrint={() => printSlips([p])} />)}
          </tbody>
        </table>
      </div>

      <AlertDialog open={Boolean(confirm)} onOpenChange={(o) => !o && !busy && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{{ approve: 'Approve this payroll?', reopen: 'Back to draft?', cancel: 'Cancel this payroll?' }[confirm]}</AlertDialogTitle>
            <AlertDialogDescription>
              {{ approve: `Net pay ${rupees(run.totals.net)} for ${run.totals.staff} staff. Payslips are locked; it can then be paid.`,
                reopen: 'The payslips can be changed again; it must be approved again before paying.',
                cancel: 'This payroll is set aside (kept on record). A new one can be made for the month.' }[confirm]}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Back</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={async () => { if (await act(confirm)) setConfirm(null) }}>{busy ? 'Working…' : 'Confirm'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {paying && (
        <PayDialog
          run={run}
          accounts={(accounts.data?.accounts ?? []).filter((a) => a.isActive)}
          busy={busy}
          onClose={() => setPaying(false)}
          onPay={async (body) => { if (await act('pay', body)) setPaying(false) }}
        />
      )}
      {portal}
    </div>
  )
}

function SlipRow({ slip, editable, campusId, onSaved, onPrint }) {
  const [form, setForm] = useState({ bonus: String(slip.bonus), unpaidDays: String(slip.unpaidDays), advanceRecovery: String(slip.advanceRecovery) })
  const [saving, setSaving] = useState(false)
  const dirty = Number(form.bonus) !== slip.bonus || Number(form.unpaidDays) !== slip.unpaidDays || Number(form.advanceRecovery) !== slip.advanceRecovery
  const save = async () => {
    setSaving(true)
    const r = await updatePayslipService(campusId, slip.id, { bonus: Number(form.bonus) || 0, unpaidDays: Number(form.unpaidDays) || 0, advanceRecovery: Number(form.advanceRecovery) || 0 })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(`${slip.staffName}: payslip saved`)
    onSaved(r.data)
  }
  const num = (key, disabled) => (
    <Input type="number" min="0" step="any" value={form[key]} disabled={disabled || saving}
      onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} className="ml-auto h-7 w-24 text-right text-xs" />
  )
  return (
    <tr className={cn(dirty && 'bg-amber-50/60 dark:bg-amber-950/20')}>
      <td className="px-3 py-2"><p className="font-medium">{slip.staffName}</p>{slip.note && <p className="text-[11px] text-muted-foreground">{slip.note}</p>}</td>
      <td className="px-3 py-2 text-right tabular-nums">{rupees(slip.basic + sumLines(slip.allowances))}</td>
      <td className="px-3 py-2 text-right tabular-nums">{editable ? num('bonus') : rupees(slip.bonus)}</td>
      <td className="px-3 py-2 text-right tabular-nums">{editable ? num('unpaidDays') : slip.unpaidDays || ''}{slip.unpaidDeduction > 0 && <span className="block text-[11px] text-muted-foreground">−{rupees(slip.unpaidDeduction)}</span>}</td>
      <td className="px-3 py-2 text-right tabular-nums">{editable && slip.advanceId ? num('advanceRecovery') : (slip.advanceRecovery ? rupees(slip.advanceRecovery) : '')}</td>
      <td className="px-3 py-2 text-right tabular-nums">{rupees(slip.totalDeductions)}</td>
      <td className="px-3 py-2 text-right font-semibold tabular-nums">{rupees(slip.net)}</td>
      <td className="px-3 py-2 text-right">
        <div className="flex justify-end gap-1">
          {editable && dirty && <Button type="button" size="xs" onClick={save} disabled={saving}>{saving ? '…' : 'Save'}</Button>}
          <Button type="button" size="xs" variant="ghost" onClick={onPrint}><Printer className="size-3" /></Button>
        </div>
      </td>
    </tr>
  )
}

function PayDialog({ run, accounts, busy, onClose, onPay }) {
  const [accountId, setAccountId] = useState(accounts.find((a) => a.type === 'bank')?.id ?? accounts[0]?.id ?? null)
  const [paidDate, setPaidDate] = useState(toLocalDateString())
  const acc = accounts.find((a) => a.id === accountId)
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pay salaries · {run.period}</DialogTitle>
          <DialogDescription>{rupees(run.totals.net)} leaves the account (one entry per staff member). Advance instalments are marked recovered. This cannot be undone.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Paid from">
            <Select value={accountId ? String(accountId) : ''} onValueChange={(v) => setAccountId(Number(v))}>
              <SelectTrigger className="w-full"><SelectValue>{(v) => accounts.find((a) => String(a.id) === v)?.name ?? 'Choose'}</SelectValue></SelectTrigger>
              <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.name} · {rupees(a.balance)}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          <Field label="Date paid"><Input type="date" max={toLocalDateString()} value={paidDate} onChange={(e) => setPaidDate(e.target.value)} /></Field>
        </div>
        {acc && acc.balance < run.totals.net && <p className="text-xs text-amber-600">{acc.name} has {rupees(acc.balance)}: it will go below zero.</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={() => onPay({ accountId, paidDate })} disabled={busy || !accountId}>{busy ? 'Paying…' : `Pay ${rupees(run.totals.net)}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
