import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { getClassFeeSetupService, assignFeesToClassesService } from '../services/classFeeAssignment.service'

const CATEGORY_LABEL = { fees: 'Fees', facilities: 'Facilities Charges', fines: 'Fines' }
const CATEGORY_ORDER = ['fees', 'facilities', 'fines']

// Fee amounts for one class or many: the amounts typed here are saved for every ticked class;
// fee heads left as they are keep each class's own amount. Saves only (challans are generated in
// the Challans tab). `classGroup` = the class it was opened from (its amounts are shown), or null.
export default function ClassFeeAssignmentModal({ open, onOpenChange, campusId, sessionId, classGroup, classes = [], onAssigned }) {
  const startId = classGroup?.id ?? null
  // a fresh read every time the dialog opens (amounts may have just been saved)
  const [stamp, setStamp] = useState(0)
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) { setWasOpen(open); if (open) setStamp((n) => n + 1) }
  const setupQ = useFeeQuery(open ? `${campusId}|${sessionId}|fee-setup|${startId ?? classes[0]?.id ?? ''}|${stamp}` : null,
    () => getClassFeeSetupService(campusId, startId ?? classes[0]?.id, { sessionId }))
  const setup = setupQ.data?.setup
  const [form, setForm] = useState(null) // { amounts, dueDay, touched:Set, picked:[] }
  const [formFor, setFormFor] = useState(null)
  const key = open && setup ? `${startId}|${stamp}` : null
  if (key && formFor !== key) {
    setFormFor(key)
    const amounts = {}
    let dueDay = ''
    for (const cat of CATEGORY_ORDER) {
      for (const item of setup[cat] ?? []) {
        if (startId && item.amount !== null) amounts[item.feeHeadId] = String(item.amount)
        if (startId && item.dueDay && !dueDay) dueDay = String(item.dueDay)
      }
    }
    setForm({ amounts, dueDay, touched: new Set(), dueTouched: false, picked: startId ? [startId] : [] })
  }
  if (!open && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)

  const close = () => { if (!saving) onOpenChange(false) }
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const changeAmount = (id, v) => setForm((f) => ({ ...f, amounts: { ...f.amounts, [id]: v }, touched: new Set(f.touched).add(id) }))
  const toggle = (id) => setForm((f) => ({ ...f, picked: f.picked.includes(id) ? f.picked.filter((x) => x !== id) : [...f.picked, id] }))

  const save = async () => {
    const items = [...form.touched].map((id) => ({ feeHeadId: Number(id), amount: form.amounts[id] === '' ? 0 : Number(form.amounts[id]) }))
    if (items.some((i) => !(i.amount >= 0))) { toast.error('Amounts cannot be negative'); return }
    const dueDay = form.dueDay === '' ? null : Number(form.dueDay)
    if (dueDay !== null && !(dueDay >= 1 && dueDay <= 31)) { toast.error('Due day: 1 to 31'); return }
    if (!items.length && !form.dueTouched) { toast.error('Change at least one amount'); return }
    setSaving(true)
    const result = await assignFeesToClassesService(campusId, {
      sessionId, classGroupIds: form.picked, items, ...(form.dueTouched && dueDay ? { dueDay } : {}),
    })
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success(`Fees saved for ${result.data.classes} class(es)`)
    onAssigned?.()
    onOpenChange(false)
  }

  const changedCount = form ? form.touched.size + (form.dueTouched ? 1 : 0) : 0
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {classGroup ? <>Fees · <RichText text={classNameText(classGroup.name)} ordinal /></> : 'Set fees for classes'}
          </DialogTitle>
          <DialogDescription>
            {classGroup ? 'Change the amounts and choose the classes to save them for.' : 'Type the amounts and tick the classes.'}
          </DialogDescription>
        </DialogHeader>

        {setupQ.loading && <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>}
        {setupQ.error && <Alert variant="destructive"><AlertDescription>{setupQ.error}</AlertDescription></Alert>}

        {setup && form && (
          <div className="grid gap-5 sm:grid-cols-[1fr_14rem]">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Label htmlFor="due-day" className="font-normal">Due day of month</Label>
                <Input id="due-day" type="number" min={1} max={31} placeholder="e.g. 10" className="w-24"
                  value={form.dueDay} onChange={(e) => set({ dueDay: e.target.value, dueTouched: true })} />
              </div>
              {CATEGORY_ORDER.map((cat) => (setup[cat]?.length > 0 && (
                <div key={cat} className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{CATEGORY_LABEL[cat]}</p>
                  {setup[cat].map((item) => (
                    <div key={item.feeHeadId} className="flex items-center justify-between gap-3">
                      <Label htmlFor={`fh-${item.feeHeadId}`} className="flex-1 text-sm font-normal">
                        {item.name}{form.touched.has(String(item.feeHeadId)) || form.touched.has(item.feeHeadId) ? <span className="ml-1 text-xs text-primary">•</span> : null}
                      </Label>
                      <Input id={`fh-${item.feeHeadId}`} type="number" min={0} step="0.01" placeholder="0" className="w-28 text-right"
                        value={form.amounts[item.feeHeadId] ?? ''} onChange={(e) => changeAmount(item.feeHeadId, e.target.value)} />
                    </div>
                  ))}
                </div>
              )))}
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Classes</p>
                <Button type="button" size="xs" variant="ghost"
                  onClick={() => set({ picked: form.picked.length === classes.length ? [] : classes.map((c) => c.id) })}>
                  {form.picked.length === classes.length ? 'None' : 'All'}
                </Button>
              </div>
              <div className="max-h-80 space-y-1.5 overflow-y-auto rounded-lg border border-border p-2">
                {classes.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={form.picked.includes(c.id)} onCheckedChange={() => toggle(c.id)} />
                    <RichText text={classNameText(c.name)} ordinal />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || !form || !form.picked.length || !changedCount}>
            {saving ? 'Saving…' : `Save${form?.picked.length > 1 ? ` for ${form.picked.length} classes` : ''}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
