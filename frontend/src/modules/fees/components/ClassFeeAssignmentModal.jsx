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
import { getCampusFeeSetupService, assignFeesToClassesService } from '../services/classFeeAssignment.service'

const CATEGORY_LABEL = { fees: 'Fees', facilities: 'Facilities Charges', fines: 'Fines' }
const CATEGORY_ORDER = ['fees', 'facilities', 'fines']
const rs = (n) => Number(n).toLocaleString('en-PK', { maximumFractionDigits: 2 })

// Fee amounts for one class or many. The boxes show what is SAVED for the ticked class(es): one
// class = its amounts; several = the amount when they all have the same, else "Now: 3rd 500 ·
// 4th 600" under the box. Typing an amount marks that fee head (•): only marked heads are saved, for
// every ticked class; the others keep each class's own amount. Saves only (challans are generated
// in the Challans tab). `classGroup` = the class it was opened from (ticked first), or null.
export default function ClassFeeAssignmentModal({ open, onOpenChange, campusId, sessionId, classGroup, classes = [], onAssigned }) {
  const startId = classGroup?.id ?? null
  // a fresh read every time the dialog opens (amounts may have just been saved)
  const [stamp, setStamp] = useState(0)
  const [wasOpen, setWasOpen] = useState(false)
  if (open !== wasOpen) { setWasOpen(open); if (open) setStamp((n) => n + 1) }
  const setupQ = useFeeQuery(open && campusId && sessionId ? `${campusId}|${sessionId}|fee-setup-all|${stamp}` : null,
    () => getCampusFeeSetupService(campusId, { sessionId }))
  const setup = setupQ.data?.setup
  const saved = setupQ.data?.amounts ?? {}
  const savedDue = setupQ.data?.dueDays ?? {}
  const [form, setForm] = useState(null) // { typed, touched:Set, dueDay, dueTouched, picked:[] }
  const [formFor, setFormFor] = useState(null)
  const key = open && setup ? `${startId}|${stamp}` : null
  if (key && formFor !== key) {
    setFormFor(key)
    setForm({ typed: {}, touched: new Set(), dueDay: '', dueTouched: false, picked: startId ? [startId] : [] })
  }
  if (!open && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)

  const close = () => { if (!saving) onOpenChange(false) }
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const changeAmount = (id, v) => setForm((f) => ({ ...f, typed: { ...f.typed, [id]: v }, touched: new Set(f.touched).add(id) }))
  const undo = (id) => setForm((f) => { const t = new Set(f.touched); t.delete(id); return { ...f, touched: t } })
  const toggle = (id) => setForm((f) => ({ ...f, picked: f.picked.includes(id) ? f.picked.filter((x) => x !== id) : [...f.picked, id] }))

  // what the ticked classes have now for a fee head: { same: value|null|undefined, list }
  const nowOf = (headId) => {
    const list = (form?.picked ?? []).map((cid) => ({ cid, amount: saved[cid]?.[headId] ?? null }))
    const values = [...new Set(list.map((x) => x.amount))]
    return { same: values.length === 1 ? values[0] : undefined, list }
  }
  const shown = (headId) => {
    if (form.touched.has(headId)) return form.typed[headId] ?? ''
    const { same } = nowOf(headId)
    return same === undefined || same === null ? '' : String(same)
  }
  const dueNow = [...new Set((form?.picked ?? []).map((cid) => savedDue[cid] ?? null))]
  const dueShown = form?.dueTouched ? form.dueDay : (dueNow.length === 1 && dueNow[0] ? String(dueNow[0]) : '')
  const className = (cid) => classes.find((c) => c.id === cid)?.name ?? ''

  const save = async () => {
    const items = [...form.touched].map((id) => ({ feeHeadId: Number(id), amount: form.typed[id] === '' || form.typed[id] == null ? 0 : Number(form.typed[id]) }))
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
            Tick the classes: the boxes show their saved amounts. Change an amount and Save: only the changed fees are saved, for every ticked class.
          </DialogDescription>
        </DialogHeader>

        {setupQ.loading && <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}</div>}
        {setupQ.error && <Alert variant="destructive"><AlertDescription>{setupQ.error}</AlertDescription></Alert>}

        {setup && form && !form.picked.length && (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">Tick a class on the right to see and change its fees.</p>
        )}
        {setup && form && (
          <div className="grid gap-5 sm:grid-cols-[1fr_14rem]">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Label htmlFor="due-day" className="font-normal">Due day of month</Label>
                <Input id="due-day" type="number" min={1} max={31} placeholder={dueNow.length > 1 ? 'different' : 'e.g. 10'} className="w-24"
                  value={dueShown} onChange={(e) => set({ dueDay: e.target.value, dueTouched: true })} />
              </div>
              {CATEGORY_ORDER.map((cat) => (setup[cat]?.length > 0 && (
                <div key={cat} className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{CATEGORY_LABEL[cat]}</p>
                  {setup[cat].map((item) => {
                    const id = item.feeHeadId
                    const touched = form.touched.has(id)
                    const now = nowOf(id)
                    const mixed = now.same === undefined
                    return (
                      <div key={id} className="space-y-0.5">
                        <div className="flex items-center justify-between gap-3">
                          <Label htmlFor={`fh-${id}`} className="flex-1 text-sm font-normal">
                            {item.name}
                            {touched && <>
                              <span className="ml-1 text-xs text-primary">• will be saved</span>
                              <button type="button" className="ml-1 text-xs text-muted-foreground underline" onClick={() => undo(id)}>undo</button>
                            </>}
                          </Label>
                          <Input id={`fh-${id}`} type="number" min={0} step="0.01" placeholder={mixed && form.picked.length > 1 ? 'different' : '0'}
                            className={`w-28 text-right ${touched ? 'border-primary' : ''}`}
                            value={shown(id)} onChange={(e) => changeAmount(id, e.target.value)} />
                        </div>
                        {mixed && form.picked.length > 1 && (
                          <p className="text-right text-[11px] text-muted-foreground">
                            Now: {now.list.map((x, i) => <span key={x.cid}>{i > 0 && ' · '}<RichText text={classNameText(className(x.cid))} ordinal /> {x.amount === null ? '—' : rs(x.amount)}</span>)}
                          </p>
                        )}
                      </div>
                    )
                  })}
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
                {classes.map((c) => {
                  const n = Object.values(saved[c.id] ?? {}).filter((v) => v > 0).length
                  return (
                    <label key={c.id} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={form.picked.includes(c.id)} onCheckedChange={() => toggle(c.id)} />
                      <RichText text={classNameText(c.name)} ordinal />
                      <span className={`ml-auto text-[11px] ${n ? 'text-muted-foreground' : 'text-amber-600'}`}>{n ? `${n} fee${n > 1 ? 's' : ''} set` : 'no fees'}</span>
                    </label>
                  )
                })}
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
