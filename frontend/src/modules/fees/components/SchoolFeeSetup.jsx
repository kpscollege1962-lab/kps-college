import { useState } from 'react'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Check, Plus } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { listClassesService } from '@/modules/classes/services/classes.service'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { listFeeHeadsService, createFeeHeadService } from '../services/feeHeads.service'
import { assignFeesToClassesService, getCampusFeeSetupService } from '../services/classFeeAssignment.service'
import { CHALLAN_GROUP_SUGGESTIONS, rupees } from '../utils/feeFormat'
import { cn } from '@/lib/utils'

const keyOf = (name) => String(name ?? '').trim().toLowerCase()
const CATS = [{ value: 'fees', label: 'Fees' }, { value: 'facilities', label: 'Facilities' }, { value: 'fines', label: 'Fines' }]
const FREQ = [{ value: 'monthly', label: 'Every month' }, { value: 'yearly', label: 'Once a year' }, { value: 'once', label: 'One time' }]

const loadSchool = async (campuses, sessionId) => {
  const out = []
  for (const c of campuses) {
    const [classes, heads] = await Promise.all([
      listClassesService(c.id, { sessionId }),
      listFeeHeadsService(c.id, { isActive: true, limit: 100 }),
    ])
    if (!classes.success) return classes
    if (!heads.success) return heads
    out.push({ ...c, classes: classes.data?.data ?? [], heads: heads.data?.data ?? [] })
  }
  return { success: true, data: out }
}

// Fees → Fee setup → "Both campuses": the school's fee setup done once. Fee heads of both campuses
// side by side (add a head to both, or to the campus that lacks it) and class fees by LEVEL (class
// 3 of each campus) saved for every campus. Each campus keeps its own heads and amounts underneath;
// choose a campus for its fee settings, opening balances and one-class changes.
export default function SchoolFeeSetup({ campuses, sessionId }) {
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('manage', 'FeeStructure')
  const canHeads = ability.can('create', 'FeeHead')
  const [stamp, setStamp] = useState(0)
  const ids = campuses.map((c) => c.id).join(',')
  const q = useFeeQuery(campuses.length ? `school-setup|${ids}|${sessionId}|${stamp}` : null, () => loadSchool(campuses, sessionId))
  const school = q.data ?? []

  const heads = new Map()
  for (const c of school) {
    for (const h of c.heads) {
      const k = keyOf(h.name)
      const x = heads.get(k) ?? { key: k, name: h.name, category: h.category, frequency: h.frequency, challan_group: h.challan_group ?? '', byCampus: {} }
      x.byCampus[c.id] = h
      heads.set(k, x)
    }
  }
  const headList = [...heads.values()].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))

  const [newHead, setNewHead] = useState({ name: '', category: 'fees', frequency: 'monthly', challan_group: '' })
  const [busy, setBusy] = useState(false)
  const addHead = async (head, onlyCampuses) => {
    setBusy(true)
    const done = []
    for (const c of school) {
      if (onlyCampuses && !onlyCampuses.includes(c.id)) continue
      if (c.heads.some((h) => keyOf(h.name) === keyOf(head.name))) continue
      const r = await createFeeHeadService(c.id, { name: head.name.trim(), category: head.category, frequency: head.frequency, challan_group: head.challan_group?.trim() || null })
      if (!r.success) { toast.error(`${c.name}: ${r.message}`); continue }
      done.push(c.name)
    }
    setBusy(false)
    if (done.length) toast.success(`"${head.name.trim()}" added at ${done.join(', ')}`)
    setNewHead({ name: '', category: 'fees', frequency: 'monthly', challan_group: '' })
    setStamp((n) => n + 1)
  }

  // class fees by level
  const levels = new Map()
  for (const c of school) {
    for (const cl of c.classes) {
      const l = levels.get(cl.level) ?? { level: cl.level, classes: [] }
      l.classes.push({ ...cl, campusId: c.id, campusName: c.name })
      levels.set(cl.level, l)
    }
  }
  const levelList = [...levels.values()].sort((a, b) => a.level - b.level)
  const [picked, setPicked] = useState([])
  const [amounts, setAmounts] = useState({})
  const [dueDay, setDueDay] = useState('')
  // the saved amounts of every class of both campuses (one read per campus): campusId -> classId -> headKey -> Rs
  const savedQ = useFeeQuery(school.length ? `school-setup-amounts|${ids}|${sessionId}|${stamp}` : null, async () => {
    const out = {}
    for (const c of school) {
      const r = await getCampusFeeSetupService(c.id, { sessionId })
      if (!r.success) return r
      const keyById = new Map(c.heads.map((h) => [h.id, keyOf(h.name)]))
      out[c.id] = {}
      for (const [classId, byHead] of Object.entries(r.data?.amounts ?? {})) {
        out[c.id][classId] = new Map(Object.entries(byHead).filter(([hid]) => keyById.has(Number(hid))).map(([hid, v]) => [keyById.get(Number(hid)), Number(v)]))
      }
    }
    return { success: true, data: out }
  })
  // the ticked classes of both campuses, level by level
  const pickedLevels = levelList.filter((l) => picked.includes(l.level))
  const pickedClasses = pickedLevels.flatMap((l) => l.classes)
  const amountOf = (cl, key) => {
    const v = savedQ.data?.[cl.campusId]?.[cl.id]?.get(key)
    return v == null ? null : v
  }
  const saveFees = async () => {
    setBusy(true)
    const lines = []
    for (const c of school) {
      const classIds = c.classes.filter((cl) => picked.includes(cl.level)).map((cl) => cl.id)
      if (!classIds.length) continue
      const items = c.heads.filter((h) => (amounts[keyOf(h.name)] ?? '') !== '').map((h) => ({ feeHeadId: h.id, amount: Number(amounts[keyOf(h.name)]) || 0 }))
      if (!items.length && !dueDay) continue
      const r = await assignFeesToClassesService(c.id, { sessionId, classGroupIds: classIds, items, ...(dueDay ? { dueDay: Number(dueDay) } : {}) })
      lines.push(r.success ? `${c.name}: ${classIds.length} class(es) saved` : `${c.name}: ${r.message}`)
    }
    setBusy(false)
    toast.success(lines.join(' · ') || 'Nothing to save')
    setAmounts({})
    setStamp((n) => n + 1)
  }

  if (q.loading) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (q.error) return <Alert variant="destructive"><AlertDescription>{q.error}</AlertDescription></Alert>

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        School fee setup for both campuses. Choose one campus above for its fee settings (late fine, challan note), opening balances and one-class changes.
      </p>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div>
          <h2 className="text-base font-semibold">Fee heads</h2>
          <p className="text-xs text-muted-foreground">Each campus has its own fee heads; the same name is the same head in the school setup.</p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Fee head</th>
                <th className="px-3 py-2 font-medium">Kind</th>
                {school.map((c) => <th key={c.id} className="px-3 py-2 font-medium">{c.name}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {headList.map((h) => {
                const missing = school.filter((c) => !h.byCampus[c.id]).map((c) => c.id)
                return (
                  <tr key={h.key}>
                    <td className="px-3 py-1.5 font-medium">{h.name}</td>
                    <td className="px-3 py-1.5 text-xs text-muted-foreground">
                      {CATS.find((x) => x.value === h.category)?.label} · {h.frequency === 'yearly' ? 'once a year' : h.frequency === 'once' ? 'one time' : 'monthly'}
                      {h.challan_group ? ` · own challan: ${h.challan_group}` : ''}
                    </td>
                    {school.map((c) => (
                      <td key={c.id} className="px-3 py-1.5">
                        {h.byCampus[c.id]
                          ? <Check className="size-4 text-emerald-600" aria-label="Yes" />
                          : canHeads
                            ? <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => addHead(h, missing)}>Add here</Button>
                            : <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {canHeads && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs">New fee head (both campuses)</Label>
              <Input className="h-8 w-56" placeholder="e.g. Computer Lab Fee" maxLength={100} value={newHead.name} onChange={(e) => setNewHead((x) => ({ ...x, name: e.target.value }))} />
            </div>
            <Select value={newHead.category} onValueChange={(v) => setNewHead((x) => ({ ...x, category: v, ...(v === 'fines' ? { frequency: 'once' } : {}) }))}>
              <SelectTrigger className="h-8 w-32"><SelectValue>{(v) => CATS.find((x) => x.value === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>{CATS.map((x) => <SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={newHead.category === 'fines' ? 'once' : newHead.frequency} disabled={newHead.category === 'fines'} onValueChange={(v) => setNewHead((x) => ({ ...x, frequency: v }))}>
              <SelectTrigger className="h-8 w-36"><SelectValue>{(v) => FREQ.find((x) => x.value === v)?.label}</SelectValue></SelectTrigger>
              <SelectContent>{FREQ.map((x) => <SelectItem key={x.value} value={x.value}>{x.label}</SelectItem>)}</SelectContent>
            </Select>
            <div className="space-y-1">
              <Label className="text-xs">Printed on</Label>
              <Input className="h-8 w-40" placeholder="Main fee challan" maxLength={40} list="school-challan-groups" value={newHead.challan_group} onChange={(e) => setNewHead((x) => ({ ...x, challan_group: e.target.value }))} />
              <datalist id="school-challan-groups">{CHALLAN_GROUP_SUGGESTIONS.map((g) => <option key={g} value={g} />)}</datalist>
            </div>
            <Button type="button" size="sm" disabled={busy || !newHead.name.trim() || heads.has(keyOf(newHead.name)) && !school.some((c) => !heads.get(keyOf(newHead.name)).byCampus[c.id])}
              onClick={() => addHead(newHead)}>
              <Plus className="mr-1 size-3.5" />Add to both campuses
            </Button>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
        <div>
          <h2 className="text-base font-semibold">Class fees by level</h2>
          <p className="text-xs text-muted-foreground">
            Tick the classes (each level covers that class on both campuses) and type the amounts. Only the heads you type change; 0 = no longer charged.
            Challans are made from Challans → Generate.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <div className="max-h-80 space-y-1 overflow-y-auto rounded-lg border border-border p-2 text-sm">
            {levelList.map((l) => (
              <label key={l.level} className="flex items-start gap-2">
                <Checkbox className="mt-0.5" checked={picked.includes(l.level)}
                  onCheckedChange={() => setPicked((p) => (p.includes(l.level) ? p.filter((x) => x !== l.level) : [...p, l.level]))} />
                <span className="leading-tight">
                  {l.classes.map((cl, i) => (
                    <span key={cl.id}>{i > 0 && ' · '}<RichText text={classNameText(cl.name)} ordinal /> <span className="text-[11px] text-muted-foreground">{cl.campusName}</span></span>
                  ))}
                </span>
              </label>
            ))}
          </div>
          <div className="space-y-2">
            <div className="divide-y divide-border rounded-lg border border-border">
              {picked.length === 0 && (
                <p className="px-3 py-2 text-xs text-muted-foreground">Tick classes on the left to see what each campus charges them now.</p>
              )}
              {headList.map((h) => {
                // what the ticked classes are charged now (only shown, nothing is saved unless typed):
                // the same everywhere = in the Rs box; different / missing somewhere = class by class, per campus
                const vals = pickedClasses.map((cl) => amountOf(cl, h.key))
                const same = pickedClasses.length > 0 && savedQ.data && vals.every((v) => v != null && v === vals[0]) ? vals[0] : null
                const differs = same == null && vals.some((v) => v != null)
                return (
                  <div key={h.key} className="flex items-start gap-2 px-3 py-1.5 text-sm">
                    <span className="flex-1">
                      {h.name}
                      {differs && (
                        <span className="mt-0.5 block space-y-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                          {pickedLevels.map((l) => {
                            const lv = l.classes.map((cl) => amountOf(cl, h.key))
                            const levelSame = lv.every((v) => v != null && v === lv[0])
                            return (
                              <span key={l.level} className="block">
                                {levelSame && l.classes.length > 1 ? (
                                  <>
                                    {l.classes.map((cl, i) => <span key={cl.id}>{i > 0 && ' / '}<RichText text={classNameText(cl.name)} ordinal /></span>)}
                                    : {rupees(lv[0])} on both campuses
                                  </>
                                ) : l.classes.map((cl, i) => (
                                  <span key={cl.id}>
                                    {i > 0 && ' · '}{cl.campusName} <RichText text={classNameText(cl.name)} ordinal />:{' '}
                                    {!h.byCampus[cl.campusId] ? 'no such fee head' : lv[i] == null ? 'not set' : rupees(lv[i])}
                                  </span>
                                ))}
                              </span>
                            )
                          })}
                        </span>
                      )}
                    </span>
                    <Input type="number" min="0" step="any" disabled={!canEdit || busy}
                      className={cn('h-7 w-28 text-right', same != null && 'placeholder:font-medium placeholder:text-foreground/80')}
                      placeholder={same != null ? `Rs ${same.toLocaleString('en-US')}` : 'Rs'}
                      title={same != null ? 'Every ticked class pays this now, on both campuses. Type to change it.' : undefined}
                      value={amounts[h.key] ?? ''} onChange={(e) => setAmounts((a) => ({ ...a, [h.key]: e.target.value }))} />
                  </div>
                )
              })}
            </div>
            {canEdit && (
              <div className="flex flex-wrap items-end justify-end gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Due day (optional)</Label>
                  <Input type="number" min="1" max="28" className="h-8 w-24" placeholder="e.g. 10" value={dueDay} onChange={(e) => setDueDay(e.target.value)} />
                </div>
                <Button type="button" disabled={busy || !picked.length || (!Object.values(amounts).some((v) => v !== '') && !dueDay)} onClick={saveFees}>
                  {busy ? 'Saving…' : `Save for ${picked.length} level(s) on both campuses`}
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
