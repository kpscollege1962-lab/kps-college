import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classNameText } from '@/modules/homework/utils/labels'
import { listClassesService } from '@/modules/classes/services/classes.service'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { listFeeHeadsService } from '../services/feeHeads.service'
import { assignFeesToClassesService } from '../services/classFeeAssignment.service'
import { generateFeeChallansService, studentFeeSummaryService } from '../services/feeOffice.service'
import { MONTH_NAMES } from '../utils/feeFormat'

const periodText = (p) => `${MONTH_NAMES[p % 12].slice(0, 3)} ${Math.floor(p / 12)}`
const keyOf = (name) => String(name ?? '').trim().toLowerCase()
const CAT = { fees: 'Fees', facilities: 'Facilities', fines: 'Fines' }

// Loads every campus's classes, fee heads and Student fees counts.
const loadSchool = async (campuses, sessionId) => {
  const out = []
  for (const c of campuses) {
    const [classes, heads, own] = await Promise.all([
      listClassesService(c.id, { sessionId }),
      listFeeHeadsService(c.id, { isActive: true, limit: 100 }),
      studentFeeSummaryService(c.id, { sessionId }),
    ])
    if (!classes.success) return classes
    if (!heads.success) return heads
    out.push({ ...c, classes: classes.data?.data ?? [], heads: heads.data?.data ?? [], own: own.data?.heads ?? [] })
  }
  return { success: true, data: out }
}

// Fees → Challans → "Both campuses" → Generate: one month (or more) for BOTH campuses at once.
// Classes are chosen by LEVEL (class 3 of each campus), fee heads by NAME (each campus has its own
// heads with the same names). Amounts typed here are saved for the chosen classes of each campus
// first. Each campus prints its own bank accounts (Cash & bank → "Print on fee challans").
export default function SchoolGenerateDialog({ open, onOpenChange, campuses, sessionId, month, year, onDone }) {
  const ids = campuses.map((c) => c.id).join(',')
  const q = useFeeQuery(open && campuses.length ? `school-gen|${ids}|${sessionId}` : null, () => loadSchool(campuses, sessionId))
  const school = q.data ?? []
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const openKey = open ? `${month}-${year}` : null
  if (openKey && formFor !== openKey) {
    setFormFor(openKey)
    setForm({ periods: [year * 12 + month - 1], levels: [], heads: null, amounts: {}, siblings: 'separate' })
  }
  if (!open && formFor !== null) setFormFor(null)

  // levels (class 3 of each campus...) and head names across the campuses
  const levels = new Map()
  for (const c of school) {
    for (const cl of c.classes) {
      const l = levels.get(cl.level) ?? { level: cl.level, classes: [] }
      l.classes.push({ ...cl, campusName: c.name })
      levels.set(cl.level, l)
    }
  }
  const levelList = [...levels.values()].sort((a, b) => a.level - b.level)
  const heads = new Map()
  for (const c of school) {
    for (const h of c.heads) {
      const k = keyOf(h.name)
      const x = heads.get(k) ?? { key: k, name: h.name, category: h.category, frequency: h.frequency, campuses: [], own: 0 }
      x.campuses.push(c.id)
      x.own += c.own.find((o) => o.feeHeadId === h.id)?.students ?? 0
      heads.set(k, x)
    }
  }
  const headList = [...heads.values()].sort((a, b) => a.name.localeCompare(b.name))
  if (form && !form.heads && q.data) {
    setForm((f) => ({ ...f, heads: headList.filter((h) => (h.category === 'fees' && h.frequency !== 'yearly') || h.own > 0).map((h) => h.key) }))
  }
  const [saving, setSaving] = useState(false)
  if (!form) return null

  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const wholeSchool = form.levels.length === 0
  const picked = form.heads ?? []
  const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
  const base = year * 12 + month - 1
  const periodOptions = Array.from({ length: 13 }, (_, i) => base - 3 + i)
  const chosen = [...form.periods].sort((a, b) => a - b)

  const submit = async () => {
    setSaving(true)
    const lines = []
    for (const c of school) {
      const classIds = (wholeSchool ? c.classes : c.classes.filter((cl) => form.levels.includes(cl.level))).map((cl) => cl.id)
      if (!classIds.length) continue
      const headIds = c.heads.filter((h) => picked.includes(keyOf(h.name))).map((h) => h.id)
      if (!headIds.length) { lines.push(`${c.name}: none of the ticked fee heads`); continue }
      const items = c.heads
        .filter((h) => form.amounts[keyOf(h.name)] !== undefined && form.amounts[keyOf(h.name)] !== '')
        .map((h) => ({ feeHeadId: h.id, amount: Number(form.amounts[keyOf(h.name)]) || 0 }))
      if (items.length) {
        const saved = await assignFeesToClassesService(c.id, { sessionId, classGroupIds: classIds, items })
        if (!saved.success) { lines.push(`${c.name}: ${saved.message}`); continue }
      }
      const r = { created: 0, skippedExisting: 0, skippedNoStructure: 0, carried: 0 }
      let failed = null
      for (const p of chosen) {
        const result = await generateFeeChallansService(c.id, {
          sessionId, month: (p % 12) + 1, year: Math.floor(p / 12),
          ...(wholeSchool ? {} : { classGroupIds: classIds }),
          feeHeadIds: headIds, siblings: form.siblings,
        })
        if (!result.success) { failed = `${periodText(p)}: ${result.message}`; break }
        for (const k of Object.keys(r)) r[k] += result.data[k] || 0
      }
      lines.push(`${c.name}: ${r.created} made` + (r.skippedExisting ? `, ${r.skippedExisting} already had one` : '')
        + (r.carried ? `, ${r.carried} carried in` : '') + (failed ? ` (stopped at ${failed})` : ''))
    }
    setSaving(false)
    toast.success(lines.join(' · ') || 'Nothing to generate', { duration: 8000 })
    onOpenChange(false)
    onDone?.()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Generate challans: both campuses</DialogTitle>
          <DialogDescription>
            Classes by level and fee heads by name, for every campus. Amounts typed here are saved for those classes on each campus
            (blank = each class keeps its own). Each campus prints its own bank account (Cash &amp; bank).
          </DialogDescription>
        </DialogHeader>
        {q.loading && <Skeleton className="h-64 w-full" />}
        {q.error && <p className="text-sm text-destructive">{q.error}</p>}
        {q.data && (
          <div className="grid gap-4 sm:grid-cols-[15rem_1fr]">
            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Months (tick one or more)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {periodOptions.map((p) => (
                    <button key={p} type="button" onClick={() => set({ periods: toggle(form.periods, p) })}
                      className={`rounded-md border px-2 py-1 text-xs ${form.periods.includes(p) ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted'}`}>
                      {periodText(p)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Classes (by level)</Label>
                <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-2 text-sm">
                  <label className="flex items-center gap-2 font-medium">
                    <Checkbox checked={wholeSchool} onCheckedChange={() => set({ levels: [] })} />Whole school
                  </label>
                  {levelList.map((l) => (
                    <label key={l.level} className="flex items-start gap-2">
                      <Checkbox className="mt-0.5" checked={!wholeSchool && form.levels.includes(l.level)} onCheckedChange={() => set({ levels: toggle(form.levels, l.level) })} />
                      <span className="leading-tight">
                        {l.classes.map((cl, i) => (
                          <span key={cl.id}>{i > 0 && ' · '}<RichText text={classNameText(cl.name)} ordinal /> <span className="text-[11px] text-muted-foreground">{cl.campusName}</span></span>
                        ))}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Brothers / sisters</Label>
                <Select value={form.siblings} onValueChange={(v) => set({ siblings: v })}>
                  <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'family' ? 'One family challan' : 'A separate challan each')}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="separate">A separate challan each</SelectItem>
                    <SelectItem value="family">One family challan (both campuses)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground">Fee heads to charge (blank amount = each class keeps its own)</p>
              <div className="divide-y divide-border rounded-lg border border-border">
                {['fees', 'facilities', 'fines'].map((cat) => headList.filter((h) => h.category === cat).length > 0 && (
                  <div key={cat} className="px-3 py-2">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{CAT[cat]}</p>
                    {headList.filter((h) => h.category === cat).map((h) => (
                      <div key={h.key} className="flex items-center gap-2 py-0.5 text-sm">
                        <Checkbox checked={picked.includes(h.key)} onCheckedChange={() => set({ heads: toggle(picked, h.key) })} />
                        <span className="flex-1">
                          {h.name}{h.frequency === 'yearly' && <span className="ml-1 text-[11px] text-muted-foreground">(once a year)</span>}
                          {h.campuses.length < school.length && <span className="block text-[11px] text-amber-700 dark:text-amber-400">Only at {school.filter((c) => h.campuses.includes(c.id)).map((c) => c.name).join(', ')}</span>}
                          {h.own > 0 && <span className="block text-[11px] text-muted-foreground">{h.own} student(s) have their own amount</span>}
                        </span>
                        <Input type="number" min="0" step="any" className="h-7 w-28 text-right" placeholder="Rs"
                          value={form.amounts[h.key] ?? ''}
                          onChange={(e) => set({ amounts: { ...form.amounts, [h.key]: e.target.value }, heads: picked.includes(h.key) ? picked : [...picked, h.key] })} />
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={saving || !q.data || !picked.length || !form.periods.length}>
            {saving ? 'Generating…' : chosen.length === 1 ? `Generate ${periodText(chosen[0])} for both campuses` : `Generate ${chosen.length} months for both campuses`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
