import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { closeAccountService, reopenAccountService } from '../services/feeOffice.service'
import { rupees } from '../utils/feeFormat'

// Close a student's fee account (fee clearance): only when nothing is owed. `target` = the
// clearance status ({ student, paidTotal, lastMonth, library }).
export function CloseAccountDialog({ target, campusId, onClose, onDone }) {
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [noteFor, setNoteFor] = useState(null)
  if (target && noteFor !== target.student.id) { setNoteFor(target.student.id); setNote('') }

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    const result = await closeAccountService(campusId, target.student.id, { note: note.trim() || null })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`Fee account of ${target.student.fullName} closed`)
    onClose()
    onDone?.(result.data)
  }

  const lib = target?.library
  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Close the fee account of {target.student.fullName}?</DialogTitle>
              <DialogDescription>
                Nothing is owed. Once closed, no new challan is made for this student and the school leaving
                certificate can be issued (as far as fees are concerned). It can be reopened later.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
              <p>Fees billed up to: <b>{target.lastMonth ?? 'no challan yet'}</b></p>
              <p>Total paid: <b>{rupees(target.paidTotal)}</b></p>
              {lib && !lib.clear && (
                <p className="mt-1 text-amber-700 dark:text-amber-400">
                  Library: {[lib.books ? `${lib.books} book(s) not returned` : null, lib.fines ? `fine ${rupees(lib.fines)} unpaid` : null].filter(Boolean).join(', ')}.
                  The SLC also needs library clearance.
                </p>
              )}
            </div>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2}
              placeholder="Note (optional), e.g. left for another city, all dues paid up to March" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Back</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Closing…' : 'Close account'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

// Reopen a closed fee account (a reason is required; the record is kept).
export function ReopenAccountDialog({ target, campusId, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [reasonFor, setReasonFor] = useState(null)
  if (target && reasonFor !== target.clearance.id) { setReasonFor(target.clearance.id); setReason('') }

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    const result = await reopenAccountService(campusId, target.clearance.id, { reason: reason.trim() })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`Fee account of ${target.student.fullName} reopened`)
    onClose()
    onDone?.(result.data)
  }

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Reopen the fee account of {target.student.fullName}?</DialogTitle>
              <DialogDescription>
                Challans can be made for the student again, and a school leaving certificate needs the account closed
                again. The closing stays on record.
              </DialogDescription>
            </DialogHeader>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={2} autoFocus
              placeholder="Reason (required), e.g. the student is staying after all" />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Back</Button>
              <Button type="submit" disabled={saving || !reason.trim()}>{saving ? 'Reopening…' : 'Reopen account'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
