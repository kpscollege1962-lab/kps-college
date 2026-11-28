import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toLocalDateString } from '@/lib/dateUtils'
import { receivePaymentService } from '../services/feeOffice.service'
import { METHODS, methodLabel, rupees } from '../utils/feeFormat'

// Receive a payment on an open challan. The amount starts at what is owed now (including a late
// fine the server will add first). On success: onDone(result, { printReceipt }).
export default function PaymentDialog({ open, onOpenChange, campusId, challan, onDone }) {
  const owed = challan ? challan.balance + (challan.pendingFine || 0) : 0
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const key = open && challan ? `${challan.id}|${challan.balance}|${challan.pendingFine}` : null
  if (key && formFor !== key) {
    setFormFor(key)
    setForm({ amount: String(owed), method: 'cash', referenceNo: '', paymentDate: toLocalDateString(), notes: '', printReceipt: true })
  }
  const [saving, setSaving] = useState(false)
  if (!challan || !form) return null

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const amount = Number(form.amount)
  const invalid = !(amount > 0) || amount > owed + 0.001

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    const result = await receivePaymentService(campusId, challan.id, {
      amount,
      method: form.method,
      referenceNo: form.referenceNo.trim() || undefined,
      paymentDate: form.paymentDate,
      notes: form.notes.trim() || undefined,
    })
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
            <DialogTitle>Receive payment</DialogTitle>
            <DialogDescription>
              {challan.challanNo} · {challan.period} · owed now <b>{rupees(owed)}</b>
              {challan.pendingFine > 0 && <> (includes the late fine of {rupees(challan.pendingFine)})</>}
            </DialogDescription>
          </DialogHeader>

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
              <Select value={form.method} onValueChange={(v) => set({ method: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => methodLabel(v)}</SelectValue></SelectTrigger>
                <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-date">Date</Label>
              <Input id="pay-date" type="date" max={toLocalDateString()} value={form.paymentDate} onChange={(e) => set({ paymentDate: e.target.value })} />
            </div>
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
