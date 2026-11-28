import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'

// "Send back" with a note (syllabus, question paper): onReturn(note) -> true when done.
export default function ReturnDialog({ target, onClose, onReturn, title = 'Send back to the teacher?' }) {
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  if (!target) return null
  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>It goes back to draft; the teacher sees your note.</DialogDescription>
        </DialogHeader>
        <Input value={note} maxLength={255} autoFocus onChange={(e) => setNote(e.target.value)} placeholder="What should change?" />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" disabled={saving} onClick={async () => {
            setSaving(true)
            const ok = await onReturn(note)
            setSaving(false)
            if (ok) { setNote(''); onClose() }
          }}>Send back</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
