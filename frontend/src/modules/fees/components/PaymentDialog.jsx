import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { useAbility } from '@casl/react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { listAccountsService } from '@/modules/finance/services/finance.service'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { receivePaymentService, payFamilyService } from '../services/feeOffice.service'
import { METHODS, methodLabel, periodOf, rupees } from '../utils/feeFormat'
import { accountLabel, allowedAccounts, entryDateLimits } from '../utils/payAccounts'
import { challanParts } from '../utils/challanParts'

// Receive a payment on an open challan, or (with `family`) one payment for a family challan that
// is shared over the children's challans. The amount starts at what is owed now (including a late
// fine the server adds first). The money goes into the chosen cash / bank account.
// On success: onDone(result, { printReceipt }).
export default function PaymentDialog({ open, onOpenChange, campusId, challan, family = null, sessionId, onDone }) {
  const ability = useAbility(AbilityContext)
  const canSeeAccounts = ability.can('read', 'FinanceAccount')
  const accountsQ = useFeeQuery(open && canSeeAccounts ? `${campusId}|fin-accounts` : null, () => listAccountsService(campusId))
  const accounts = (accountsQ.data?.accounts ?? []).filter((a) => a.isActive)
  const wholeOwed = family ? family.balance : challan ? challan.balance + (challan.pendingFine || 0) : 0
  // a challan with lines of several categories can be paid slip by slip (the Individual print):
  // Fees (with arrears and the late fine) / Facilities / Fines
  const slips = !family && challan ? challanParts(challan).map((p) => ({ ...p, owed: p.balance + (p.key === 'fees' ? challan.pendingFine || 0 : 0) })) : []
  const slipOptions = slips.length > 1 ? slips.filter((p) => p.owed > 0) : []
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const key = open && (challan || family) ? (family ? `f${family.familyNo}|${family.balance}` : `${challan.id}|${challan.balance}|${challan.pendingFine}`) : null
  if (key && formFor !== key) {
    setFormFor(key)
    setForm({ amount: String(wholeOwed), part: 'whole', method: 'cash', accountId: 'auto', referenceNo: '', paymentDate: toLocalDateString(), notes: '', printReceipt: true })
  }
  const [saving, setSaving] = useState(false)
  if ((!challan && !family) || !form) return null
  const slip = slipOptions.find((p) => p.key === form.part) ?? null
  const owed = slip ? slip.owed : wholeOwed
  const slipName = (p) => (p.name && p.name !== p.label ? `${p.label} (${p.name})` : p.label)
  // only the accounts the server accepts: cash -> cash accounts; bank / online / cheque -> the
  // bank(s) printed on the challan (else any bank account). "auto" = what the server picks.
  const wantType = form.method === 'cash' ? 'cash' : 'bank'
  const ownChallans = family ? (family.challans ?? []).filter((c) => !c.campusId || c.campusId === family.campusId) : [challan]
  const options = allowedAccounts(accounts, form.method, ownChallans)
  const printedFirst = wantType === 'bank'
    ? (ownChallans[0]?.bankAccounts ?? []).map((b) => options.find((a) => a.id === Number(b.accountId))).find(Boolean)
    : null
  const autoAccount = wantType === 'cash'
    ? (options.find((a) => a.isDefault) ?? options[0])
    : (printedFirst ?? options.find((a) => a.isDefault && !a.shared) ?? options.find((a) => !a.shared) ?? options[0])
  const dates = entryDateLimits(ability.can('backdate', 'FinanceTransaction'))
  // an old due billed by the other campus (the student moved here): the money goes into that
  // campus's account, so there is nothing to choose
  const otherCampus = !family && challan.otherCampus ? challan.campusName ?? 'the other campus' : null
  const noAccount = canSeeAccounts && accountsQ.data && !options.length && !otherCampus
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const amount = Number(form.amount)
  const invalid = !(amount > 0) || amount > owed + 0.001 || noAccount

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    const body = {
      amount,
      method: form.method,
      referenceNo: form.referenceNo.trim() || undefined,
      paymentDate: form.paymentDate,
      notes: form.notes.trim() || undefined,
      ...(form.accountId !== 'auto' ? { accountId: Number(form.accountId) } : {}),
      ...(slip ? { part: slip.key } : {}),
    }
    const result = family
      ? await payFamilyService(campusId, family.familyNo, { ...body, sessionId, ...(family.group ? { group: family.group } : {}) })
      : await receivePaymentService(campusId, challan.id, body)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`${rupees(amount)} received`)
    onOpenChange(false)
    onDone?.(result.data, { printReceipt: form.printReceipt })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{family ? `Family payment · ${family.familyNo}` : 'Receive payment'}</DialogTitle>
            <DialogDescription>
              {family
                ? <>{family.challans.length} children · owed now <b>{rupees(owed)}</b>. Shared over the children&apos;s challans, the earliest due first; a receipt for each child.
                  {family.otherCampuses?.length > 0 && <> The share of a child at {family.otherCampuses.map((c) => c.name).join(', ')} goes into that campus&apos;s cash / bank account.</>}</>
                : <>{challan.challanNo} · {periodOf(challan)}{challan.fromSession ? ` (session ${challan.fromSession})` : ''} · owed now <b>{rupees(owed)}</b>
                  {challan.pendingFine > 0 && (!slip || slip.key === 'fees') && <> (includes the late fine of {rupees(challan.pendingFine)})</>}</>}
            </DialogDescription>
          </DialogHeader>
          {family && (
            <ul className="divide-y divide-border rounded-lg border border-border text-xs">
              {family.challans.filter((c) => c.balance + (c.pendingFine || 0) > 0).map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-2.5 py-1.5">
                  <span className="min-w-0 flex-1 truncate"><b>{c.student?.fullName}</b> · {periodOf(c)}</span>
                  {c.campusName && <span className={c.campusId === family.campusId ? 'text-muted-foreground' : 'rounded bg-sky-100 px-1 font-medium text-sky-800 dark:bg-sky-950 dark:text-sky-300'}>{c.campusName}</span>}
                  <span className="tabular-nums font-medium">{rupees(c.balance + (c.pendingFine || 0))}</span>
                </li>
              ))}
            </ul>
          )}

          {slipOptions.length > 0 && (
            <div className="space-y-1.5">
              <Label>For</Label>
              <Select value={form.part} onValueChange={(v) => {
                const p = slipOptions.find((x) => x.key === v)
                set({ part: v, amount: String(p ? p.owed : wholeOwed) })
              }}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => {
                  const p = slipOptions.find((x) => x.key === v)
                  return p ? `${slipName(p)} slip · ${rupees(p.owed)}` : `Whole challan · ${rupees(wholeOwed)}`
                }}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="whole">Whole challan · {rupees(wholeOwed)}</SelectItem>
                  {slipOptions.map((p) => <SelectItem key={p.key} value={p.key}>{slipName(p)} slip · {rupees(p.owed)}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {slip ? 'The receipt is for this slip only.' : 'Shared over the slips: Fees first, then Facilities, then Fines.'}
              </p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pay-amount">Amount</Label>
              <div className="flex gap-2">
                <Input id="pay-amount" type="number" inputMode="decimal" min="1" step="any" value={form.amount}
                  onChange={(e) => set({ amount: e.target.value })} className="text-lg font-semibold" autoFocus />
                <Button type="button" variant="outline" onClick={() => set({ amount: String(owed) })}>Full</Button>
              </div>
              {amount > owed + 0.001 && <p className="text-xs text-destructive">More than owed ({rupees(owed)}).</p>}
              {amount > 0 && amount < owed && <p className="text-xs text-muted-foreground">Part payment: {rupees(owed - amount)} stays owed.</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Paid by</Label>
              <Select value={form.method} onValueChange={(v) => set({ method: v, accountId: 'auto' })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => methodLabel(v)}</SelectValue></SelectTrigger>
                <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-date">Date</Label>
              <Input id="pay-date" type="date" max={dates.max} min={dates.min} value={form.paymentDate} onChange={(e) => set({ paymentDate: e.target.value })} />
              {dates.min && <p className="text-[11px] text-muted-foreground">Up to 3 days back; an older date: the Campus Admin.</p>}
            </div>
            {noAccount && (
              <p className="text-xs text-destructive sm:col-span-2">
                No active {wantType} account {wantType === 'bank' ? 'printed on this challan' : ''} at this campus: add one in Cash &amp; bank, or choose another way of paying.
              </p>
            )}
            {otherCampus && <p className="text-xs text-muted-foreground sm:col-span-2">This challan was made by {otherCampus}: the money goes into that campus&apos;s account.</p>}
            {canSeeAccounts && options.length > 0 && !otherCampus && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Into account</Label>
                <Select value={form.accountId} onValueChange={(v) => set({ accountId: v })}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{(v) => {
                      if (v === 'auto') return autoAccount ? accountLabel(autoAccount) : '—'
                      const acc = options.find((x) => String(x.id) === v)
                      return acc ? accountLabel(acc) : 'Account'
                    }}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">{autoAccount ? accountLabel(autoAccount) : '—'}</SelectItem>
                    {options.filter((acc) => acc.id !== autoAccount?.id).map((acc) => (
                      <SelectItem key={acc.id} value={String(acc.id)}>{accountLabel(acc)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {wantType === 'bank' && options.length < accounts.filter((a) => a.type === 'bank').length && (
                  <p className="text-[11px] text-muted-foreground">Only the bank account(s) printed on this challan.</p>
                )}
              </div>
            )}
            {form.method !== 'cash' && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pay-ref">Reference / slip no</Label>
                <Input id="pay-ref" value={form.referenceNo} maxLength={100} onChange={(e) => set({ referenceNo: e.target.value })} placeholder="Bank slip, transaction or cheque no" />
              </div>
            )}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pay-notes">Note (optional)</Label>
              <Input id="pay-notes" value={form.notes} maxLength={255} onChange={(e) => set({ notes: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Checkbox checked={form.printReceipt} onCheckedChange={(v) => set({ printReceipt: Boolean(v) })} />
              Print the receipt
            </label>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || invalid}>{saving ? 'Saving…' : `Receive ${amount > 0 ? rupees(amount) : ''}`}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
