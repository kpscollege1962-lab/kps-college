import { useState } from 'react'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Pencil, Wallet } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { studentOwnFeesService, saveStudentOwnFeesService } from '../services/feeOffice.service'
import { rupees } from '../utils/feeFormat'
import ApplyWhen from './ApplyWhen'
import { appliedText } from '../utils/applyWhen'

const CAT = { fees: 'Fees', facilities: 'Facilities', fines: 'Fines' }

// Collect fee → a student: their OWN amounts (Transport by route…, Fees → Student fees) beside the
// class amounts, and (manage FeeStructure) "Change" to set them right here: blank = the class
// amount, 0 = not charged. Challans already made stay as they are; the next ones use it.
export default function OwnFeesCard({ campusId, sessionId, enrollmentId, studentName }) {
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('manage', 'FeeStructure')
  const [stamp, setStamp] = useState(0)
  const q = useFeeQuery(ability.can('read', 'FeeStructure') ? `${campusId}|${sessionId}|own-fees|${enrollmentId}|${stamp}` : null,
    () => studentOwnFeesService(campusId, enrollmentId, { sessionId }))
  const [open, setOpen] = useState(false)
  const heads = q.data?.heads ?? []
  if (!q.data) return null
  const own = heads.filter((h) => h.ownAmount !== null)

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm">
      <Wallet className="size-4 text-muted-foreground" />
      <span className="font-medium">Own amounts</span>
      {own.length === 0 ? (
        <span className="text-muted-foreground">None: pays the class amounts</span>
      ) : (
        <span className="flex flex-wrap gap-1.5">
          {own.map((h) => (
            <span key={h.feeHeadId} className="rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-xs" title={h.note || undefined}>
              {h.name}: <b>{h.ownAmount === 0 ? 'not charged' : rupees(h.ownAmount)}</b>
              {h.classAmount !== null && <span className="text-muted-foreground"> (class {rupees(h.classAmount)})</span>}
              {h.note && <span className="text-muted-foreground"> · {h.note}</span>}
              {h.frequency === 'once' && h.ownAmount > 0 && (
                <span className="text-muted-foreground"> · {h.chargedOn ? `charged on ${h.chargedOn.challanNo}` : 'next challan'}</span>
              )}
            </span>
          ))}
        </span>
      )}
      {canEdit && (
        <Button type="button" size="xs" variant="outline" className="ml-auto" onClick={() => setOpen(true)}>
          <Pencil className="mr-1 size-3" />Change
        </Button>
      )}
      {open && (
        <OwnFeesDialog campusId={campusId} sessionId={sessionId} enrollmentId={enrollmentId} studentName={studentName}
          heads={heads} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); setStamp((n) => n + 1) }} />
      )}
    </div>
  )
}

function OwnFeesDialog({ campusId, sessionId, enrollmentId, studentName, heads, onClose, onSaved }) {
  const [rows, setRows] = useState(() => heads.map((h) => ({ ...h, amount: h.ownAmount === null ? '' : String(h.ownAmount), noteText: h.note ?? '' })))
  const [saving, setSaving] = useState(false)
  const [apply, setApply] = useState('next')
  const setRow = (id, patch) => setRows((r) => r.map((x) => (x.feeHeadId === id ? { ...x, ...patch } : x)))
  const changed = rows.filter((r) => (r.amount === '' ? null : Number(r.amount)) !== r.ownAmount || (r.amount !== '' && r.noteText.trim() !== (r.note ?? '')) || r.again)
  const bad = rows.some((r) => r.amount !== '' && !(Number(r.amount) >= 0))

  const save = async () => {
    setSaving(true)
    const r = await saveStudentOwnFeesService(campusId, enrollmentId, {
      sessionId, apply,
      items: changed.map((x) => ({ feeHeadId: x.feeHeadId, amount: x.amount === '' ? null : Number(x.amount), note: x.noteText.trim() || null })),
    })
    setSaving(false)
    if (!r.success) { toast.error(r.message); return }
    toast.success(apply === 'now' ? `Saved. ${appliedText(r.data?.now)}` : 'Saved: the next challans use these amounts', { duration: 8000 })
    onSaved()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Own amounts: {studentName}</DialogTitle>
          <DialogDescription>
            Blank = the class amount. 0 = not charged. Challans already made stay as they are; the next challans use these amounts.
          </DialogDescription>
        </DialogHeader>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground">
            <th className="py-1 font-medium">Fee head</th><th className="py-1 text-right font-medium">Class amount</th>
            <th className="px-2 py-1 font-medium">Own amount</th><th className="py-1 font-medium">Note (e.g. route)</th>
          </tr></thead>
          <tbody>
            {['fees', 'facilities', 'fines'].map((cat) => rows.filter((r) => r.category === cat).length > 0 && [
              <tr key={cat}><td colSpan={4} className="pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{CAT[cat]}</td></tr>,
              ...rows.filter((r) => r.category === cat).map((r) => (
                <tr key={r.feeHeadId} className={r.amount !== '' ? 'bg-primary/5' : undefined}>
                  <td className="py-1">
                    {r.name}{r.frequency === 'yearly' && <span className="ml-1 text-[11px] text-muted-foreground">(once a year)</span>}
                    {r.frequency === 'once' && <span className="ml-1 text-[11px] text-muted-foreground">(one time)</span>}
                    {r.frequency === 'once' && r.chargedOn && r.ownAmount > 0 && (
                      <div className="text-[11px] text-muted-foreground">
                        {r.again ? 'Charged again on the next challan' : <>Charged on {r.chargedOn.challanNo} · <button type="button" className="font-medium text-primary hover:underline" onClick={() => setRow(r.feeHeadId, { again: true })}>Charge again</button></>}
                      </div>
                    )}
                  </td>
                  <td className="py-1 text-right text-muted-foreground">{r.classAmount === null ? 'not set' : rupees(r.classAmount)}</td>
                  <td className="px-2 py-1">
                    <Input type="number" min="0" step="any" className="h-7 w-28 text-right" placeholder="class" value={r.amount}
                      onChange={(e) => setRow(r.feeHeadId, { amount: e.target.value })} />
                  </td>
                  <td className="py-1">
                    <Input className="h-7" maxLength={120} disabled={r.amount === ''} value={r.noteText} onChange={(e) => setRow(r.feeHeadId, { noteText: e.target.value })} />
                  </td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
        <ApplyWhen value={apply} onChange={setApply} disabled={saving} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || bad || !changed.length}>{saving ? 'Saving…' : 'Save'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
