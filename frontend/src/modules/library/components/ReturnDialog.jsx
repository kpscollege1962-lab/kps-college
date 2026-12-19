import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { returnBookService } from '../api/library.api'
import { fmtDay, rs } from '../utils/libraryFormat'

// Take a book back: condition ok / damaged (fine typed) / lost (fine = the book's price, can be
// changed). A late return adds the late fine by itself (shown).
export default function ReturnDialog({ campusId, loan, price, onClose, onDone }) {
  const [condition, setCondition] = useState('ok')
  const [damageFine, setDamageFine] = useState('')
  const [lostFine, setLostFine] = useState(price != null ? String(price) : '')
  const [busy, setBusy] = useState(false)
  const late = loan.fineSoFar ?? 0
  const extra = condition === 'lost' ? Number(lostFine) || 0 : condition === 'damaged' ? Number(damageFine) || 0 : 0
  const save = async () => {
    setBusy(true)
    const r = await returnBookService(campusId, loan.id, {
      condition, ...(condition === 'damaged' ? { damageFine: Number(damageFine) || 0 } : {}), ...(condition === 'lost' ? { lostFine: lostFine === '' ? null : Number(lostFine) } : {}),
    })
    setBusy(false)
    if (!r.success) { toast.error(r.message); return }
    const fine = r.data.loan.fine
    toast.success(fine.amount > 0 ? `Book back. Fine ${rs(fine.amount)} (${fine.reason}) to pay` : 'Book back. No fine')
    onDone?.(r.data.loan)
  }
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Take the book back</DialogTitle>
          <DialogDescription>{loan.book?.title} · copy {loan.accessionNo} · {loan.borrower?.name} · due {fmtDay(loan.dueOn)}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <div className="space-y-1">
            <Label className="text-xs">Condition</Label>
            <div className="grid grid-cols-3 gap-1 rounded-md border p-0.5">
              {[['ok', 'Good'], ['damaged', 'Damaged'], ['lost', 'Lost']].map(([v, l]) => (
                <button key={v} type="button" onClick={() => setCondition(v)}
                  className={`rounded px-2 py-1 text-xs ${condition === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>{l}</button>
              ))}
            </div>
          </div>
          {condition === 'damaged' && (
            <div className="space-y-1"><Label htmlFor="rt-dmg" className="text-xs">Damage fine (Rs, 0 = none)</Label>
              <Input id="rt-dmg" type="number" min="0" value={damageFine} onChange={(e) => setDamageFine(e.target.value)} /></div>
          )}
          {condition === 'lost' && (
            <div className="space-y-1"><Label htmlFor="rt-lost" className="text-xs">Charge for the lost book (Rs; the book's price)</Label>
              <Input id="rt-lost" type="number" min="0" value={lostFine} onChange={(e) => setLostFine(e.target.value)} /></div>
          )}
          <div className="rounded-lg bg-muted/60 p-2 text-xs">
            {late > 0 ? <>Late: {loan.lateDays} day(s) = {rs(late)}<br /></> : <>Not late.<br /></>}
            Fine to pay: <b>{rs(late + extra)}</b>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Take back'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
