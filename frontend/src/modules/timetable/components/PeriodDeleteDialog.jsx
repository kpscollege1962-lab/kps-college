import { useState } from 'react'
import { Eraser, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { periodLabel } from '../utils/periodLabel'

// The × on a period heading: EMPTY the column (lessons removed; the period, its times and the
// classes' break sides stay) or DELETE the period (everything in it; later periods move up one,
// so the numbers stay without a gap). Deleting needs the period's name typed. The periods belong to
// the campus: emptying is for the session on the page (`rows`), deleting takes the lessons of the
// other running session's classes too.
function Choice({ value, mode, setMode, icon, title, text, danger }) {
  return (
    <button
      type="button"
      onClick={() => setMode(value)}
      aria-pressed={mode === value}
      className={cn(
        'flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors',
        mode === value ? (danger ? 'border-destructive bg-destructive/5' : 'border-primary bg-primary/5') : 'hover:bg-muted/50',
      )}
    >
      <span className={cn('mt-0.5 shrink-0 [&_svg]:size-4', danger ? 'text-destructive' : 'text-primary')}>{icon}</span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{text}</span>
      </span>
    </button>
  )
}

export default function PeriodDeleteDialog({ period, periods, rows, saving, onEmpty, onDelete, onClose }) {
  const [mode, setMode] = useState('empty')
  const [typed, setTyped] = useState('')
  const [shownFor, setShownFor] = useState(null)
  if ((period?.id ?? null) !== shownFor) {
    setShownFor(period?.id ?? null)
    setMode(period?.is_assembly ? 'delete' : 'empty')
    setTyped('')
  }
  if (!period) return null

  const name = periodLabel(period.is_assembly, period.period_number)
  const all = (period.slots ?? []).filter((s) => s.label || s.subject_id_1 || s.subject_id_2 || s.staff_id_1 || s.staff_id_2)
  const lessons = all.filter((s) => rows.some((r) => r.classGroupId === s.class_group_id && r.sectionId === s.section_id)).length
  const elsewhere = all.length - lessons
  const later = period.is_assembly ? 0 : periods.filter((p) => !p.is_assembly && p.period_number > period.period_number).length
  const canDelete = typed.trim().toUpperCase() === name.toUpperCase()

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{name}: empty or delete?</DialogTitle>
          <DialogDescription>{lessons} lesson{lessons === 1 ? '' : 's'} in this column.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {!period.is_assembly && (
            <Choice
              mode={mode} setMode={setMode}
              value="empty" icon={<Eraser />} title="Empty this column"
              text={`Remove the ${lessons} lesson${lessons === 1 ? '' : 's'}. ${name}, its times and the break sides stay. Undo can bring them back.`}
            />
          )}
          <Choice
            mode={mode} setMode={setMode}
            value="delete" icon={<Trash2 />} danger title="Delete the period"
            text={`${name} goes with its times${lessons ? ` and ${lessons} lesson${lessons === 1 ? '' : 's'}` : ''}${elsewhere ? `, and ${elsewhere} lesson${elsewhere === 1 ? '' : 's'} of the other running session` : ''}.${later ? ` The ${later} later period${later === 1 ? '' : 's'} move up one (P${period.period_number + 1} becomes P${period.period_number}…).` : ''} This cannot be undone.`}
          />
          {mode === 'delete' && (
            <div className="space-y-1 pt-1">
              <p className="text-xs text-muted-foreground">Type <span className="font-semibold text-foreground">{name}</span> to delete it.</p>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} className="h-8" autoFocus placeholder={name} />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          {mode === 'empty'
            ? <Button onClick={() => onEmpty(period)} disabled={saving || !lessons}>Empty {name}</Button>
            : <Button variant="destructive" onClick={() => onDelete(period)} disabled={saving || !canDelete}>Delete {name}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
