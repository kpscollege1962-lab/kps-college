import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { parseLocalDate, toLocalDateString } from '@/lib/dateUtils'
import { nonWorkingReason } from '@/lib/workingDays'
import RichText from '@/modules/homework/components/RichText'

const inDays = (from, n) => {
  const d = parseLocalDate(from)
  d.setDate(d.getDate() + n)
  return toLocalDateString(d)
}

// A special assignment (project, extra work): its own Assigned Date (today or later) and Due
// Date (any later day), apart from the day's classwork and homework. Several may be given.
// The class + subject come from the filter above.
export default function SpecialAssignmentForm({ classLabel, subjectName, saving, error, onSubmit, onCancel }) {
  const today = toLocalDateString()
  const [assignedDate, setAssignedDate] = useState(today)
  const [dueDate, setDueDate] = useState(() => inDays(today, 7))
  const [text, setText] = useState('')

  let problem = null
  if (!assignedDate || !dueDate) problem = 'Choose both dates.'
  else if (assignedDate < today) problem = 'The assigned date cannot be in the past.'
  else if (dueDate < assignedDate) problem = 'The due date cannot be before the assigned date.'

  const canSave = !saving && !problem && Boolean(text.trim())
  const dueNote = !problem && nonWorkingReason(dueDate)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (canSave) onSubmit({ assignedDate, dueDate, special: text })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">
        Special assignment for{' '}
        <span className="font-medium text-foreground">
          <RichText text={classLabel} ordinal /> {subjectName}
        </span>
        . Students hand it in by the due date; it prints on the assignment sheet of its assigned date.
      </p>

      <div className="grid gap-3 sm:grid-cols-2 md:w-[28rem]">
        <div className="space-y-1.5">
          <Label htmlFor="sa-assigned">Assigned Date</Label>
          <Input id="sa-assigned" type="date" min={today} value={assignedDate} disabled={saving}
            onChange={(e) => setAssignedDate(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sa-due">Due Date</Label>
          <Input id="sa-due" type="date" min={assignedDate || today} value={dueDate} disabled={saving}
            onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sa-text">Special assignment</Label>
        <Textarea id="sa-text" dir="auto" rows={4} value={text} disabled={saving}
          onChange={(e) => setText(e.target.value)} placeholder="What the students have to do" />
      </div>

      {problem && <p className="text-xs text-amber-600 dark:text-amber-400">{problem}</p>}
      {dueNote && <p className="text-xs text-amber-600 dark:text-amber-400">The due date falls on {dueNote}.</p>}
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" disabled={!canSave}>{saving ? 'Saving…' : 'Give assignment'}</Button>
      </div>
    </form>
  )
}
