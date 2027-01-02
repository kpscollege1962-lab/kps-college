import { useState } from 'react'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { listAccountsService } from '@/modules/finance/services/finance.service'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { receivePaymentsBatchService } from '../services/feeOffice.service'
import { accountLabel, allowedAccounts, entryDateLimits } from '../utils/payAccounts'
import { METHODS, methodLabel, periodOf, rupees } from '../utils/feeFormat'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'

const r2 = (n) => Math.round(n * 100) / 100

// Collect fee: open challans in one table — owed, the amount paid now, and the balance left
// (worked out). One "Receive" takes them all (a receipt for each challan). `withStudent` = the
// list of many students (Collect fee with nobody picked): a Student column, no spreading.
export default function MultiPayPanel({ campusId, challans, onDone, withStudent = false, title = 'Receive payment', onOpenStudent }) {
  const ability = useAbility(AbilityContext)
  const canSeeAccounts = ability.can('read', 'FinanceAccount')
  const accountsQ = useFeeQuery(canSeeAccounts ? `${campusId}|fin-accounts` : null, () => listAccountsService(campusId))
  const accounts = (accountsQ.data?.accounts ?? []).filter((a) => a.isActive)
  const owedOf = (c) => r2(c.balance + (c.pendingFine || 0))
  const [paid, setPaid] = useState({})
  const [form, setForm] = useState({ method: 'cash', accountId: 'auto', paymentDate: toLocalDateString(), referenceNo: '', printReceipt: true })
  const [saving, setSaving] = useState(false)

  const amountOf = (c) => (paid[c.id] === undefined || paid[c.id] === '' ? 0 : Number(paid[c.id]))
  const bad = challans.filter((c) => !(amountOf(c) >= 0) || amountOf(c) > owedOf(c) + 0.001)
  const total = r2(challans.reduce((s, c) => s + (amountOf(c) || 0), 0))
  const owedAll = r2(challans.reduce((s, c) => s + owedOf(c), 0))
  const paying = challans.filter((c) => amountOf(c) > 0)
  // (an old due of another campus goes into that campus's own account, whatever is chosen here)
  const options = allowedAccounts(accounts, form.method, paying.filter((c) => !c.otherCampus))
  const dates = entryDateLimits(ability.can('backdate', 'FinanceTransaction'))
  // Spread one amount over the challans, the earliest due first.
  const spread = (value) => {
    let left = Number(value) || 0
    const next = {}
    for (const c of [...challans].sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))) {
      const take = r2(Math.min(left, owedOf(c)))
      next[c.id] = take > 0 ? String(take) : ''
      left = r2(left - take)
    }
    setPaid(next)
  }

  // one request: every challan is paid or none (the server refuses the whole batch on any problem)
  const receive = async () => {
    const items = challans.map((c) => ({ challanId: c.id, amount: amountOf(c) })).filter((i) => i.amount > 0)
    if (!items.length) return
    setSaving(true)
    const r = await receivePaymentsBatchService(campusId, {
      items, method: form.method, paymentDate: form.paymentDate,
      referenceNo: form.referenceNo.trim() || undefined,
      ...(form.accountId !== 'auto' ? { accountId: Number(form.accountId) } : {}),
    })
    setSaving(false)
    if (!r.success) { toast.error(`Nothing was saved: ${r.message}`); return }
    const results = r.data.results.map((x) => ({ ...x, row: challans.find((c) => c.id === x.challanId) }))
    toast.success(`${rupees(total)} received on ${results.length} challan(s)`)
    setPaid({})
    onDone?.(results, { printReceipt: form.printReceipt })
  }

  const set = (p) => setForm((f) => ({ ...f, ...p }))
  return (
    <div className="space-y-3 rounded-2xl border-2 border-primary/30 bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{title}</p>
        {!withStudent && <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Amount received</span>
          <Input type="number" min="0" className="h-8 w-32" placeholder={String(owedAll)} onChange={(e) => spread(e.target.value)} />
          <Button type="button" size="sm" variant="outline" onClick={() => spread(owedAll)}>Full</Button>
        </div>}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            {withStudent && <th className="py-1.5 font-medium">Student</th>}
            <th className="py-1.5 font-medium">Challan</th>
            <th className="py-1.5 text-right font-medium">Owed</th>
            <th className="py-1.5 text-right font-medium">Paid amount</th>
            <th className="py-1.5 text-right font-medium">Balance</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {challans.map((c) => {
            const a = amountOf(c)
            const over = a > owedOf(c) + 0.001
            return (
              <tr key={c.id}>
                {withStudent && (
                  <td className="py-1.5 pr-2">
                    {onOpenStudent
                      ? <button type="button" className="text-left font-medium hover:text-primary hover:underline" onClick={() => onOpenStudent(c.enrollmentId)}>{c.student?.fullName}</button>
                      : <p className="font-medium">{c.student?.fullName}</p>}
                    <p className="text-[11px] text-muted-foreground"><RichText text={classLabelText(c.class?.className, c.class?.sectionName)} ordinal /></p>
                  </td>
                )}
                <td className="py-1.5">{periodOf(c)} <span className="font-mono text-xs text-muted-foreground">{c.challanNo}</span>{c.fromSession && <span className="block text-[11px] text-amber-700 dark:text-amber-400">old dues, session {c.fromSession}{c.otherCampus ? ` · ${c.campusName}` : ''}</span>}{c.pendingFine > 0 && <span className="block text-[11px] text-amber-700 dark:text-amber-400">incl. late fine {rupees(c.pendingFine)}</span>}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {withStudent
                    ? <button type="button" title="Paid in full" className="underline decoration-dotted hover:text-primary" onClick={() => setPaid((p) => ({ ...p, [c.id]: String(owedOf(c)) }))}>{rupees(owedOf(c))}</button>
                    : rupees(owedOf(c))}
                </td>
                <td className="py-1.5 text-right">
                  <Input type="number" min="0" step="any" className={`ml-auto h-8 w-28 text-right ${over ? 'border-destructive' : ''}`}
                    value={paid[c.id] ?? ''} onChange={(e) => setPaid((p) => ({ ...p, [c.id]: e.target.value }))} />
                </td>
                <td className={`py-1.5 text-right font-semibold tabular-nums ${over ? 'text-destructive' : owedOf(c) - a > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600'}`}>
                  {over ? 'too much' : rupees(r2(owedOf(c) - (a || 0)))}
                </td>
              </tr>
            )
          })}
          <tr className="font-semibold">
            <td className="py-1.5" colSpan={withStudent ? 2 : 1}>Total</td>
            <td className="py-1.5 text-right tabular-nums">{rupees(owedAll)}</td>
            <td className="py-1.5 text-right tabular-nums">{rupees(total)}</td>
            <td className="py-1.5 text-right tabular-nums">{rupees(r2(owedAll - total))}</td>
          </tr>
        </tbody>
      </table>
      <div className="flex flex-wrap items-end gap-2">
        <Select value={form.method} onValueChange={(v) => set({ method: v, accountId: 'auto' })}>
          <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => methodLabel(v)}</SelectValue></SelectTrigger>
          <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
        </Select>
        {canSeeAccounts && accounts.length > 0 && (
          <Select value={form.accountId} onValueChange={(v) => set({ accountId: v })}>
            <SelectTrigger className="h-8 w-56"><SelectValue>{(v) => (v === 'auto' ? (form.method === 'cash' ? 'Default cash account' : "Each challan's printed bank") : (() => { const x = options.find((o) => String(o.id) === v); return x ? accountLabel(x) : 'Account' })())}</SelectValue></SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{form.method === 'cash' ? 'Default cash account' : "Each challan's printed bank (else default bank)"}</SelectItem>
              {options.map((x) => <SelectItem key={x.id} value={String(x.id)}>{accountLabel(x)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Input type="date" className="h-8 w-40" max={dates.max} min={dates.min} value={form.paymentDate} onChange={(e) => set({ paymentDate: e.target.value })} title={dates.min ? 'Up to 3 days back' : undefined} />
        {form.method !== 'cash' && <Input className="h-8 w-40" placeholder="Slip / cheque no" value={form.referenceNo} onChange={(e) => set({ referenceNo: e.target.value })} />}
        <label className="flex items-center gap-1.5 text-xs"><Checkbox checked={form.printReceipt} onCheckedChange={(v) => set({ printReceipt: Boolean(v) })} />Print receipts</label>
        <Button type="button" className="ml-auto" disabled={saving || !(total > 0) || bad.length > 0} onClick={receive}>
          {saving ? 'Saving…' : `Receive ${total > 0 ? rupees(total) : ''}`}
        </Button>
      </div>
    </div>
  )
}
