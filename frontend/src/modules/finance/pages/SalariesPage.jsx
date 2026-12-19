import { useFinanceAbility } from '../hooks/useFinanceAbility'
import CampusTag from '../components/CampusTag'
import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { History, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { useFeeQuery } from '@/modules/fees/hooks/useFeeQuery'
import {
  staffPayService, salaryHistoryService, setSalaryService, listAdvancesService, giveAdvanceService, cancelAdvanceService, listAccountsService,
} from '../services/finance.service'
import { rupees, longDate, sumLines } from '../utils/financeFormat'
import { Field, Pill, Empty } from '../components/Bits'
import ReasonDialog from '../components/ReasonDialog'

const ADVANCE_STATUS = {
  open: { label: 'Being recovered', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  closed: { label: 'Repaid', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground line-through' },
}

// Finance → Salaries & advances: each staff member's monthly pay (basic + allowances − deductions,
// from a date: a raise is a new entry, history kept) and advances / loans recovered from payroll.
export default function SalariesPage() {
  const { campusId } = useOutletContext()
  const ability = useFinanceAbility()
  const staff = useFeeQuery(`${campusId}|staff-pay`, () => staffPayService(campusId))
  const advances = useFeeQuery(`${campusId}|advances`, () => listAdvancesService(campusId))
  const accounts = useFeeQuery(`${campusId}|accounts`, () => listAccountsService(campusId))
  const [editing, setEditing] = useState(null)
  const [history, setHistory] = useState(null)
  const [giving, setGiving] = useState(false)
  const [cancelling, setCancelling] = useState(null)

  const rows = staff.data?.staff ?? []
  const withPay = rows.filter((s) => s.salary)
  const monthly = withPay.reduce((s, r) => s + r.salary.net, 0)

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">Salaries</h2>
          {staff.data && <p className="text-sm text-muted-foreground">{withPay.length} of {rows.length} staff have a salary · monthly net {rupees(monthly)}</p>}
        </div>
        {staff.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
        {staff.error && <Alert variant="destructive"><AlertDescription>{staff.error}</AlertDescription></Alert>}
        {staff.data && (rows.length === 0 ? <Empty>No active staff at this campus.</Empty> : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Staff</th>
                  <th className="px-3 py-2 text-right font-medium">Basic</th>
                  <th className="px-3 py-2 text-right font-medium">Allowances</th>
                  <th className="px-3 py-2 text-right font-medium">Deductions</th>
                  <th className="px-3 py-2 text-right font-medium">Net</th>
                  <th className="px-3 py-2 font-medium">From</th>
                  <th className="px-3 py-2 text-right font-medium">Advance owed</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((s) => (
                  <tr key={s.staffId}>
                    <td className="px-3 py-2"><p className="font-medium">{s.fullName}<CampusTag row={s} /></p>{s.employeeNo && <p className="font-mono text-[11px] text-muted-foreground">{s.employeeNo}</p>}</td>
                    {s.salary ? (
                      <>
                        <td className="px-3 py-2 text-right tabular-nums">{rupees(s.salary.basic)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rupees(sumLines(s.salary.allowances))}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{rupees(sumLines(s.salary.deductions))}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">{rupees(s.salary.net)}</td>
                        <td className="px-3 py-2 text-xs">{longDate(s.salary.effectiveFrom)}</td>
                      </>
                    ) : <td colSpan={5} className="px-3 py-2 text-xs text-amber-600">No salary set: not on payroll</td>}
                    <td className={cn('px-3 py-2 text-right tabular-nums', s.advanceOwed > 0 && 'text-amber-600')}>{s.advanceOwed ? rupees(s.advanceOwed) : ''}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Button type="button" size="xs" variant="ghost" onClick={() => setHistory(s)}><History className="size-3" /></Button>
                        {ability.can('create', 'SalaryStructure') && <Button type="button" size="xs" variant="outline" onClick={() => setEditing(s)}>{s.salary ? 'Change' : 'Set salary'}</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-semibold">Advances &amp; loans</h2>
          {ability.can('create', 'StaffAdvance') && <Button type="button" size="sm" onClick={() => setGiving(true)} disabled={!rows.length}><Plus className="mr-1.5 size-3.5" />Give advance</Button>}
        </div>
        {advances.data && ((advances.data.advances ?? []).length === 0 ? <Empty>No advances given.</Empty> : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Staff</th><th className="px-3 py-2 font-medium">Given</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th><th className="px-3 py-2 text-right font-medium">Per month</th>
                  <th className="px-3 py-2 text-right font-medium">Recovered</th><th className="px-3 py-2 text-right font-medium">Left</th>
                  <th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {advances.data.advances.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2"><p className="font-medium">{a.staffName}<CampusTag row={a} /></p>{a.note && <p className="text-[11px] text-muted-foreground">{a.note}</p>}</td>
                    <td className="px-3 py-2 text-xs">{longDate(a.givenDate)} · {a.accountName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupees(a.amount)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupees(a.installment)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupees(a.recovered)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">{a.status === 'cancelled' ? '' : rupees(a.remaining)}</td>
                    <td className="px-3 py-2"><Pill meta={ADVANCE_STATUS[a.status]} /></td>
                    <td className="px-3 py-2 text-right">
                      {a.status === 'open' && a.recovered === 0 && ability.can('cancel', 'StaffAdvance') && (
                        <Button type="button" size="xs" variant="ghost" className="text-destructive" onClick={() => setCancelling(a)}>Cancel</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      {editing && <SalaryDialog campusId={campusId} person={editing} onClose={() => setEditing(null)} onSaved={() => staff.reload()} />}
      {history && <HistoryDialog campusId={campusId} person={history} onClose={() => setHistory(null)} />}
      {giving && (
        <AdvanceDialog campusId={campusId} staff={rows} accounts={(accounts.data?.accounts ?? []).filter((a) => a.isActive)}
          onClose={() => setGiving(false)} onSaved={() => { advances.reload(); staff.reload(); accounts.reload() }} />
      )}
      <ReasonDialog
        open={Boolean(cancelling)}
        title="Cancel this advance?"
        description={cancelling && `${rupees(cancelling.amount)} to ${cancelling.staffName} goes back into ${cancelling.accountName}. Only possible while nothing has been recovered.`}
        confirmLabel="Cancel advance"
        onClose={() => setCancelling(null)}
        onConfirm={async (reason) => {
          const r = await cancelAdvanceService(campusId, cancelling.id, { reason })
          if (r.success) { toast.success('Advance cancelled'); advances.reload(); staff.reload() } else toast.error(r.message)
          return r
        }}
      />
    </div>
  )
}

function Lines({ title, lines, onChange, placeholder }) {
  const set = (i, patch) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">{title}</span>
        <Button type="button" size="xs" variant="ghost" onClick={() => onChange([...lines, { name: '', amount: '' }])}><Plus className="size-3" />Add</Button>
      </div>
      {lines.length === 0 && <p className="text-[11px] text-muted-foreground">None.</p>}
      {lines.map((l, i) => (
        <div key={i} className="flex gap-2">
          <Input value={l.name} maxLength={60} onChange={(e) => set(i, { name: e.target.value })} placeholder={placeholder} className="h-8" />
          <Input type="number" min="0" step="any" value={l.amount} onChange={(e) => set(i, { amount: e.target.value })} className="h-8 w-28" placeholder="Rs" />
          <Button type="button" size="icon-sm" variant="ghost" onClick={() => onChange(lines.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="size-3.5" /></Button>
        </div>
      ))}
    </div>
  )
}

function SalaryDialog({ campusId, person, onClose, onSaved }) {
  const cur = person.salary
  const [form, setForm] = useState({
    effectiveFrom: toLocalDateString().slice(0, 8) + '01',
    basic: cur ? String(cur.basic) : '',
    allowances: cur?.allowances?.length ? cur.allowances.map((l) => ({ ...l, amount: String(l.amount) })) : [],
    deductions: cur?.deductions?.length ? cur.deductions.map((l) => ({ ...l, amount: String(l.amount) })) : [],
    note: '',
  })
  const [saving, setSaving] = useState(false)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const net = (Number(form.basic) || 0) + sumLines(form.allowances) - sumLines(form.deductions)

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    const clean = (ls) => ls.filter((l) => l.name.trim() && Number(l.amount) > 0).map((l) => ({ name: l.name.trim(), amount: Number(l.amount) }))
    const r = await setSalaryService(campusId, person.staffId, {
      effectiveFrom: form.effectiveFrom, basic: Number(form.basic), allowances: clean(form.allowances), deductions: clean(form.deductions), note: form.note,
    })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Salary saved')
    onClose()
    onSaved()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Salary · {person.fullName}</DialogTitle>
            <DialogDescription>Applies from the date below (payrolls of later months use it). The old salary stays in the history.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Effective from"><Input type="date" value={form.effectiveFrom} onChange={(e) => set({ effectiveFrom: e.target.value })} /></Field>
            <Field label="Basic pay (Rs / month)"><Input type="number" min="1" step="any" value={form.basic} onChange={(e) => set({ basic: e.target.value })} autoFocus /></Field>
          </div>
          <Lines title="Allowances" lines={form.allowances} onChange={(v) => set({ allowances: v })} placeholder="e.g. House rent" />
          <Lines title="Deductions every month" lines={form.deductions} onChange={(v) => set({ deductions: v })} placeholder="e.g. Income tax" />
          <Field label="Note (optional)"><Input value={form.note} maxLength={255} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Annual increment" /></Field>
          <p className="text-sm">Net each month: <b>{rupees(net)}</b></p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || !(Number(form.basic) > 0) || net < 0}>{saving ? 'Saving…' : 'Save salary'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HistoryDialog({ campusId, person, onClose }) {
  const h = useFeeQuery(`${campusId}|salary|${person.staffId}`, () => salaryHistoryService(campusId, person.staffId))
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Salary history · {person.fullName}</DialogTitle></DialogHeader>
        {h.loading && <Skeleton className="h-24 w-full" />}
        {h.data && (h.data.history.length === 0 ? <p className="text-sm text-muted-foreground">No salary set yet.</p> : (
          <div className="max-h-80 space-y-2 overflow-y-auto">
            {h.data.history.map((s) => (
              <div key={s.id} className="rounded-lg border border-border p-2 text-sm">
                <p className="flex justify-between font-medium"><span>From {longDate(s.effectiveFrom)}</span><span>Net {rupees(s.net)}</span></p>
                <p className="text-xs text-muted-foreground">
                  Basic {rupees(s.basic)}
                  {s.allowances.map((l) => ` + ${l.name} ${rupees(l.amount)}`).join('')}
                  {s.deductions.map((l) => ` − ${l.name} ${rupees(l.amount)}`).join('')}
                  {s.note ? ` · ${s.note}` : ''}
                </p>
              </div>
            ))}
          </div>
        ))}
      </DialogContent>
    </Dialog>
  )
}

function AdvanceDialog({ campusId, staff, accounts, onClose, onSaved }) {
  const [form, setForm] = useState({ staffId: null, accountId: accounts.find((a) => a.type === 'cash')?.id ?? accounts[0]?.id, givenDate: toLocalDateString(), amount: '', installment: '', note: '' })
  const [saving, setSaving] = useState(false)
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const amount = Number(form.amount)
  const inst = Number(form.installment)
  const ok = form.staffId && form.accountId && amount > 0 && inst > 0 && inst <= amount
  const submit = async (e) => {
    e.preventDefault()
    if (!ok) return
    setSaving(true)
    const r = await giveAdvanceService(campusId, { ...form, amount, installment: inst })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Advance given: it will be recovered from payroll')
    onClose()
    onSaved()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader><DialogTitle>Give advance / loan</DialogTitle><DialogDescription>Paid now from the account; recovered from each payroll until repaid.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Staff" className="sm:col-span-2">
              <Select value={form.staffId ? String(form.staffId) : ''} onValueChange={(v) => set({ staffId: Number(v) })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => staff.find((s) => String(s.staffId) === v)?.fullName ?? 'Choose staff member'}</SelectValue></SelectTrigger>
                <SelectContent>{staff.map((s) => <SelectItem key={s.staffId} value={String(s.staffId)}>{s.fullName}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Amount (Rs)"><Input type="number" min="1" step="any" value={form.amount} onChange={(e) => set({ amount: e.target.value })} /></Field>
            <Field label="Recover per month (Rs)" hint={amount > 0 && inst > 0 ? `About ${Math.ceil(amount / inst)} month(s)` : null}>
              <Input type="number" min="1" step="any" value={form.installment} onChange={(e) => set({ installment: e.target.value })} />
            </Field>
            <Field label="Paid from">
              <Select value={form.accountId ? String(form.accountId) : ''} onValueChange={(v) => set({ accountId: Number(v) })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => accounts.find((a) => String(a.id) === v)?.name ?? 'Choose'}</SelectValue></SelectTrigger>
                <SelectContent>{accounts.map((a) => <SelectItem key={a.id} value={String(a.id)}>{a.name} · {rupees(a.balance)}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Date"><Input type="date" max={toLocalDateString()} value={form.givenDate} onChange={(e) => set({ givenDate: e.target.value })} /></Field>
            <Field label="Note (optional)" className="sm:col-span-2"><Input value={form.note} maxLength={255} onChange={(e) => set({ note: e.target.value })} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || !ok}>{saving ? 'Saving…' : 'Give advance'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
