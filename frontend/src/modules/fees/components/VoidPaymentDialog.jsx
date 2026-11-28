import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { voidPaymentService } from '../services/feeOffice.service'
import { rupees } from '../utils/feeFormat'

// Void a payment entered by mistake: kept on record (who, when, why) and no longer counted.
export default function VoidPaymentDialog({ target, onClose, campusId, onDone }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [reasonFor, setReasonFor] = useState(null)
  if (target && reasonFor !== target.payment.id) { setReasonFor(target.payment.id); setReason('') }

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    const result = await voidPaymentService(campusId, target.challan.id, target.payment.id, { reason: reason.trim() })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`Receipt ${target.payment.receiptNo} voided`)
    onClose()
    onDone?.(result.data)
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Void receipt {target.payment.receiptNo}?</DialogTitle>
              <DialogDescription>
                {rupees(target.payment.amount)} on {target.challan.challanNo} stops counting and the challan owes it again.
                The receipt is kept, marked void, with your name and the reason.
              </DialogDescription>
            </DialogHeader>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} placeholder="Reason (required), e.g. entered on the wrong student" autoFocus />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Keep it</Button>
              <Button type="submit" variant="destructive" disabled={saving || !reason.trim()}>{saving ? 'Voiding…' : 'Void receipt'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
