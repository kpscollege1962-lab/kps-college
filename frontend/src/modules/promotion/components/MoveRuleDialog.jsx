import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'

const WHO = [
  { value: 'boys', label: 'Boys' },
  { value: 'girls', label: 'Girls' },
  { value: 'all', label: 'Every student' },
]

// Who goes to another campus at promotion (the Female Campus's boys to the Male Campus when they
// reach its lowest class). "From class" = automatic (the other campus's lowest class) or chosen.
export default function MoveRuleDialog({ open, onOpenChange, campusName, move, onSave }) {
  const [toId, setToId] = useState(String(move?.toCampus?.id ?? 'none'))
  const [who, setWho] = useState(move?.who ?? 'boys')
  const [level, setLevel] = useState(move?.set && !move.auto ? String(move.level) : 'auto')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const to = (move?.campuses ?? []).find((c) => String(c.id) === toId) ?? null
  const levels = to?.levels ?? []
  const lowest = levels[0] ?? null
  const chosenLevel = level === 'auto' ? lowest : levels.find((l) => String(l.level) === level) ?? null

  const pickCampus = (v) => { setToId(v); setLevel('auto') }

  const save = async () => {
    setSaving(true)
    setError(null)
    const body = to ? { toCampusId: to.id, who, level: level === 'auto' ? null : Number(level) } : { toCampusId: null }
    const r = await onSave(body)
    setSaving(false)
    if (r.success) onOpenChange(false)
    else setError(r.message)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Moving to another campus</DialogTitle>
          <DialogDescription>
            Students of {campusName} who go to another campus when they are promoted into its classes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Move to</Label>
            <Select value={toId} onValueChange={pickCampus}>
              <SelectTrigger className="w-full">
                <SelectValue>{() => to?.name ?? 'Nobody moves'}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Nobody moves</SelectItem>
                {(move?.campuses ?? []).map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {to && (
            <>
              <div className="space-y-1.5">
                <Label>Who moves</Label>
                <div className="flex gap-2">
                  {WHO.map((w) => (
                    <button key={w.value} type="button" aria-pressed={who === w.value} onClick={() => setWho(w.value)}
                      className={cn('flex-1 rounded-lg border bg-card px-3 py-1.5 text-sm transition-colors',
                        who === w.value ? 'border-primary font-medium ring-1 ring-primary' : 'border-border hover:bg-muted/50')}>
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>From class</Label>
                <Select value={level} onValueChange={setLevel}>
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {() => (level === 'auto'
                        ? `Automatic: the lowest class of ${to.name}${lowest ? ` (${lowest.name})` : ''}`
                        : chosenLevel?.name ?? 'Choose')}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Automatic: the lowest class of {to.name}{lowest ? ` (${lowest.name})` : ''}</SelectItem>
                    {levels.map((l) => <SelectItem key={l.level} value={String(l.level)}>{l.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                {!levels.length && (
                  <p className="text-xs text-amber-700 dark:text-amber-400">{to.name} has no classes yet.</p>
                )}
              </div>

              <p className="rounded-md bg-muted px-2.5 py-2 text-xs">
                {WHO.find((w) => w.value === who)?.label} of {campusName} promoted into {chosenLevel?.name ?? 'that class'} or above are
                enrolled at {to.name} in the next session (the section of the same name). The rest stay at {campusName}.
                {level === 'auto' && ' Automatic follows the lowest class of the other campus when its classes change.'}
              </p>
            </>
          )}

          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving || (to && !levels.length)}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
