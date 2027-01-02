import { useMemo, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'

const nameOf = (c) => (c.campusName ? `${c.name} · ${c.campusName}` : c.name)

const REASONS = [
  { value: 're_exam', label: 'Re-exam passed', hint: 'The student sat a re-exam and passed it.' },
  { value: 'affidavit', label: "Father's affidavit", hint: 'The father gave an affidavit asking for time.' },
  { value: 'other', label: 'Other', hint: 'Write the reason below.' },
]

// A student who repeats the class (failed) is moved up (Super Admin / School Admin): into a higher
// class of the next session, or Passed out when it was the school's last class.
// A student who moves with the campus rule (the Female Campus's boys) gets the other campus's classes
// from its move class up (moveClasses, "3rd · Male Campus").
export default function MoveUpDialog({ open, onOpenChange, row, cls, nextClasses, moveClasses = [], nextSession, onSave }) {
  const higher = useMemo(() => {
    const from = cls?.level ?? 0
    const there = row?.moving ? moveClasses.filter((c) => c.level > from) : []
    const moveFrom = there.length ? Math.min(...moveClasses.map((c) => c.level)) : Infinity
    const here = (nextClasses ?? []).filter((c) => c.level > from && c.level < moveFrom)
    return [...here, ...there]
  }, [nextClasses, moveClasses, cls, row])
  const last = Boolean(cls?.last) && !higher.length
  const [reason, setReason] = useState('re_exam')
  const [note, setNote] = useState('')
  const [classId, setClassId] = useState(() => String((higher.find((c) => c.id === cls?.upClass?.id) ?? higher[0])?.id ?? ''))
  const chosen = higher.find((c) => String(c.id) === classId) ?? null
  const sectionDefault = () => {
    const secs = chosen?.sections ?? []
    return String(secs.find((s) => s.name === row?.sectionName)?.id ?? (secs.length === 1 ? secs[0].id : ''))
  }
  const [sectionId, setSectionId] = useState(sectionDefault)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const pickClass = (v) => {
    setClassId(v)
    const secs = higher.find((c) => String(c.id) === v)?.sections ?? []
    setSectionId(String(secs.find((s) => s.name === row?.sectionName)?.id ?? (secs.length === 1 ? secs[0].id : '')))
  }

  const needsSection = !last && (chosen?.sections?.length ?? 0) > 1
  const ready = reason && (reason !== 'other' || note.trim()) && (last || (chosen && (!needsSection || sectionId)))

  const save = async () => {
    setSaving(true)
    setError(null)
    const body = last
      ? { reason, note: note.trim() || null, passOut: true }
      : { reason, note: note.trim() || null, classGroupId: Number(classId), sectionId: sectionId ? Number(sectionId) : null }
    const r = await onSave(body)
    setSaving(false)
    if (r.success) onOpenChange(false)
    else setError(r.message)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change the class</DialogTitle>
          <DialogDescription>
            {row?.student?.fullName} repeats {cls?.className}
            {row?.done?.percent !== null && row?.done?.percent !== undefined ? ` (${row.done.percent}%)` : ' (no result)'}.
            {last ? ' This is the last class: the student will be marked Passed out.' : ` Move up into a higher class of ${nextSession?.name ?? 'the next session'}.`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Why</Label>
            <div className="grid gap-2">
              {REASONS.map((r) => (
                <button key={r.value} type="button" aria-pressed={reason === r.value}
                  onClick={() => setReason(r.value)}
                  className={cn('rounded-lg border bg-card px-3 py-2 text-left text-sm transition-colors',
                    reason === r.value ? 'border-primary ring-1 ring-primary' : 'border-border hover:bg-muted/50')}>
                  <span className="font-medium">{r.label}</span>
                  <span className="block text-xs text-muted-foreground">{r.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="move-note">{reason === 'other' ? 'Reason' : 'Note (optional)'}</Label>
            <Textarea id="move-note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder={reason === 're_exam' ? 'e.g. 52% in the re-exam' : reason === 'affidavit' ? 'e.g. affidavit dated …, time till March' : ''} />
          </div>

          {!last && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Class ({nextSession?.name})</Label>
                <Select value={classId} onValueChange={pickClass}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{() => (chosen ? nameOf(chosen) : 'Choose')}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {higher.map((c) => <SelectItem key={c.id} value={String(c.id)}>{nameOf(c)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Section</Label>
                <Select value={sectionId} onValueChange={setSectionId} disabled={!chosen || !(chosen.sections?.length)}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{() => chosen?.sections?.find((s) => String(s.id) === sectionId)?.name ?? (chosen?.sections?.length ? 'Choose' : 'None')}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(chosen?.sections ?? []).map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {!higher.length && (
                <p className="col-span-2 text-xs text-amber-700 dark:text-amber-400">
                  {nextSession?.name} has no class above {cls?.className} yet: add it in Classes first.
                </p>
              )}
            </div>
          )}

          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={!ready || saving}>
            {saving ? 'Saving…' : last ? 'Mark passed out' : `Move to ${chosen ? nameOf(chosen) : 'the class'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
