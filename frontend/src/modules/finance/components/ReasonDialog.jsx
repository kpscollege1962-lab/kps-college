import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

// Asks for a reason, then runs `onConfirm(reason)` (returns { success }). Used to void, reject or cancel.
export default function ReasonDialog({ open, title, description, confirmLabel = 'Confirm', onClose, onConfirm }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [openFor, setOpenFor] = useState(false)
  if (open !== openFor) { setOpenFor(open); if (open) setReason('') }

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    const result = await onConfirm(reason.trim())
    setSaving(false)
    if (result?.success) onClose()
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} placeholder="Reason (required)" autoFocus />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Back</Button>
            <Button type="submit" variant="destructive" disabled={saving || !reason.trim()}>{saving ? 'Saving…' : confirmLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
