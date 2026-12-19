import { useState } from 'react'
import { toast } from 'sonner'
import { Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { updateExamService } from '../services/exams.service'

const MODES = [
  { value: 'this', label: 'This exam only', hint: 'One examination marks policy: the overall result = this exam' },
  { value: 'sum', label: 'All added', hint: 'The marks of the chosen exams added together' },
  { value: 'weighted', label: 'Weighted', hint: 'Each exam counts for a share, e.g. First term 30 + Final 70' },
]
const DEFAULT_NOTE = {
  this: 'Result declared according to one examination marks policy',
  sum: 'Result declared according to the marks of all examinations added',
  weighted: 'Result declared according to weighted examination marks',
}

const policyText = (p, exams = []) => {
  if (!p || p.mode === 'this') return 'This exam only (one examination marks policy)'
  const name = (id) => exams.find((e) => e.id === id)?.name ?? p.exams.find((x) => x.examId === id)?.name ?? 'an exam'
  if (p.mode === 'sum') return `All added: ${p.exams.map((x) => name(x.examId)).join(' + ')}`
  return `Weighted: ${p.exams.map((x) => `${name(x.examId)} ${x.weight ?? 0}`).join(' + ')}`
}

// Results & DMCs: how the OVERALL result on the result cards is worked out (the exam office
// decides per exam; saved on the exam, locked once results are published).
export default function OverallPolicy({ campusId, exam, exams, canEdit, onSaved }) {
  const [open, setOpen] = useState(false)
  const policy = exam.overallPolicy ?? { mode: 'this', exams: [] }
  // exams of the same session, up to this one (later exams cannot count on this card)
  const session = (exams ?? []).filter((e) => e.sessionId === exam.sessionId)
  const when = (e) => `${e.startDate ?? '9999-12-31'}-${String(e.id).padStart(9, '0')}`
  const choices = session.filter((e) => when(e) <= when(exam)).sort((a, b) => when(a).localeCompare(when(b)))
  const locked = exam.status === 'published'

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm">
      <span className="text-muted-foreground">Overall result on the result cards:</span>
      <b>{policyText(policy, exams)}</b>
      {canEdit && (
        <Button type="button" size="xs" variant="outline" className="ml-auto" disabled={locked} title={locked ? 'Unpublish the results to change it' : undefined} onClick={() => setOpen(true)}>
          <Settings2 className="mr-1 size-3.5" />Change
        </Button>
      )}
      {open && <PolicyDialog campusId={campusId} exam={exam} policy={policy} choices={choices} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onSaved() }} />}
    </div>
  )
}

function PolicyDialog({ campusId, exam, policy, choices, onClose, onSaved }) {
  const [mode, setMode] = useState(policy.mode)
  const [picked, setPicked] = useState(() => {
    const m = new Map((policy.exams ?? []).map((x) => [x.examId, x.weight == null ? '' : String(x.weight)]))
    if (!m.size) for (const e of choices) m.set(e.id, '')
    m.set(exam.id, m.get(exam.id) ?? '')
    return m
  })
  const [note, setNote] = useState(policy.note && policy.note !== DEFAULT_NOTE[policy.mode] ? policy.note : '')
  const [busy, setBusy] = useState(false)
  const toggle = (id) => setPicked((m) => {
    const next = new Map(m)
    if (next.has(id)) { if (id !== exam.id) next.delete(id) } else next.set(id, '')
    return next
  })
  const weightSum = [...picked.values()].reduce((a, w) => a + (Number(w) || 0), 0)
  const problem = mode === 'this' ? null
    : picked.size < 2 ? 'Choose at least two exams'
      : mode === 'weighted' && !(weightSum > 0) ? 'Give the exams a weight' : null

  const save = async () => {
    setBusy(true)
    const body = mode === 'this'
      ? { overallPolicy: { mode, note: note.trim() || null } }
      : { overallPolicy: { mode, note: note.trim() || null, exams: [...picked].map(([examId, w]) => ({ examId, weight: mode === 'weighted' ? Number(w) || 0 : null })) } }
    const r = await updateExamService(campusId, exam.id, body)
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success('Overall result saved')
    onSaved()
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Overall result</DialogTitle>
          <DialogDescription>How the “Overall Result” row of {exam.name}&apos;s result cards is worked out. Every exam of the session up to this one is listed on the card.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-2">
          {MODES.map((m) => (
            <button key={m.value} type="button" aria-pressed={mode === m.value} onClick={() => setMode(m.value)}
              className={`rounded-lg border p-2 text-left text-sm ${mode === m.value ? 'border-primary bg-primary/5' : 'border-border bg-card hover:bg-muted/50'}`}>
              <span className="block font-medium">{m.label}</span>
              <span className="block text-[11px] text-muted-foreground">{m.hint}</span>
            </button>
          ))}
        </div>
        {mode !== 'this' && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium">Exams that count</p>
            {choices.map((e) => (
              <label key={e.id} className="flex items-center gap-2 rounded-lg border border-border px-2 py-1.5 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={picked.has(e.id)} disabled={e.id === exam.id} onChange={() => toggle(e.id)} />
                <span className="flex-1">{e.name}{e.id === exam.id ? ' (this exam)' : ''}{e.status !== 'published' && e.id !== exam.id ? <span className="text-[11px] text-amber-700 dark:text-amber-400"> · not published</span> : null}</span>
                {mode === 'weighted' && picked.has(e.id) && (
                  <Input type="number" min="0" max="100" className="h-7 w-20" placeholder="weight" aria-label={`Weight of ${e.name}`}
                    value={picked.get(e.id)} onChange={(ev) => setPicked((m) => new Map(m).set(e.id, ev.target.value))} />
                )}
              </label>
            ))}
            {mode === 'weighted' && <p className="text-[11px] text-muted-foreground">Out of {weightSum || 0}: each exam&apos;s percentage × its weight. Pass = the overall percentage reaches {exam.passPercent}%.</p>}
            {mode === 'sum' && <p className="text-[11px] text-muted-foreground">Totals and marks added. Pass = the overall percentage reaches {exam.passPercent}%.</p>}
          </div>
        )}
        <div className="space-y-1">
          <Label htmlFor="op-note" className="text-xs">Note printed on the card (optional)</Label>
          <Input id="op-note" maxLength={200} value={note} placeholder={DEFAULT_NOTE[mode]} onChange={(e) => setNote(e.target.value)} />
        </div>
        {problem && <p className="text-sm text-destructive">{problem}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy || !!problem}>{busy ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
