import { useState } from 'react'
import { useOutletContext } from 'react-router'
import { toast } from 'sonner'
import { useAbility } from '@casl/react'
import { Plus } from 'lucide-react'
import { AbilityContext } from '@/casl/AbilityProvider'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import RichText from '@/modules/homework/components/RichText'
import { classLabelText } from '@/modules/homework/utils/labels'
import { useFeeQuery } from '../hooks/useFeeQuery'
import { listConcessionsService, createConcessionService, updateConcessionService } from '../services/feeOffice.service'
import { listFeeHeadsService } from '../services/feeHeads.service'
import { CONCESSION_KINDS, concessionText, kindLabel } from '../utils/feeFormat'
import StudentSearch from '../components/StudentSearch'
import { useTableSort } from '@/hooks/useTableSort'
import { SortHead } from '@/components/ui/sort-head'

// Fees → Concessions: discounts per student for this session (sibling, staff child, merit,
// need-based, other), a % or a fixed amount, on one fee head or on all monthly fees. They apply to
// challans generated after they are saved. Switched off, never deleted.
export default function FeeConcessionsPage() {
  const { campusId, sessionId } = useOutletContext()
  const ability = useAbility(AbilityContext)
  const canEdit = ability.can('create', 'FeeConcession')
  const [showOff, setShowOff] = useState(false)
  const list = useFeeQuery(`${campusId}|${sessionId}|concessions`, () => listConcessionsService(campusId, { sessionId }))
  const heads = useFeeQuery(`${campusId}|heads`, () => listFeeHeadsService(campusId, { isActive: true, limit: 100 }))
  const [editing, setEditing] = useState(null) // {} = new, or a concession

  const all = list.data?.concessions ?? []
  const rows = showOff ? all : all.filter((c) => c.isActive)
  const sort = useTableSort(rows, {
    name: (c) => c.student?.fullName, cls: (c) => `${c.class?.className ?? ''} ${c.class?.sectionName ?? ''}`, kind: (c) => kindLabel(c.kind),
    value: (c) => concessionText(c), note: (c) => c.note, by: (c) => c.approvedByName,
  })

  const toggle = async (c) => {
    const result = await updateConcessionService(campusId, c.id, { isActive: !c.isActive })
    if (!result.success) { toast.error(result.message); return }
    toast.success(c.isActive ? 'Concession switched off' : 'Concession switched on')
    list.reload()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">
          {all.filter((c) => c.isActive).length} active concession(s). Changes apply to challans generated from now on.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={showOff} onCheckedChange={setShowOff} /> Show switched off
        </label>
        {canEdit && (
          <Button type="button" size="sm" className="ml-auto" onClick={() => setEditing({})}>
            <Plus className="mr-1.5 size-3.5" />Add concession
          </Button>
        )}
      </div>

      {list.loading && <Skeleton className="h-48 w-full rounded-2xl" />}
      {list.error && <Alert variant="destructive"><AlertDescription>{list.error}</AlertDescription></Alert>}
      {list.data && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">No concessions yet.</div>
      )}
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <SortHead sort={sort} k="name" className="px-3 py-2 font-medium">Student</SortHead>
                <SortHead sort={sort} k="cls" className="px-3 py-2 font-medium">Class</SortHead>
                <SortHead sort={sort} k="kind" className="px-3 py-2 font-medium">Kind</SortHead>
                <SortHead sort={sort} k="value" className="px-3 py-2 font-medium">Concession</SortHead>
                <SortHead sort={sort} k="note" className="px-3 py-2 font-medium">Note</SortHead>
                <SortHead sort={sort} k="by" className="px-3 py-2 font-medium">Approved by</SortHead>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sort.rows.map((c) => (
                <tr key={c.id} className={cn(!c.isActive && 'text-muted-foreground')}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{c.student?.fullName}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">{c.student?.grNo}</p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2"><RichText text={classLabelText(c.class?.className, c.class?.sectionName)} ordinal /></td>
                  <td className="px-3 py-2">{kindLabel(c.kind)}</td>
                  <td className="px-3 py-2 font-medium">{concessionText(c)}{!c.isActive && ' (off)'}</td>
                  <td className="px-3 py-2 text-xs">{c.note}</td>
                  <td className="px-3 py-2 text-xs">{c.approvedByName}</td>
                  <td className="px-3 py-2 text-right">
                    {canEdit && (
                      <div className="flex justify-end gap-1">
                        <Button type="button" size="xs" variant="ghost" onClick={() => setEditing(c)}>Edit</Button>
                        <Button type="button" size="xs" variant="outline" onClick={() => toggle(c)}>{c.isActive ? 'Switch off' : 'Switch on'}</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConcessionDialog
        target={editing}
        onClose={() => setEditing(null)}
        campusId={campusId}
        sessionId={sessionId}
        heads={heads.data?.data ?? []}
        onSaved={() => list.reload()}
      />
    </div>
  )
}

function ConcessionDialog({ target, onClose, campusId, sessionId, heads, onSaved }) {
  const isNew = target && !target.id
  const [form, setForm] = useState(null)
  const [formFor, setFormFor] = useState(null)
  const key = target ? (target.id ?? 'new') : null
  if (key !== null && formFor !== key) {
    setFormFor(key)
    setForm({
      student: target.id ? { enrollmentId: target.enrollmentId, student: target.student } : null,
      kind: target.kind ?? 'sibling',
      mode: target.mode ?? 'percent',
      value: target.value != null ? String(target.value) : '',
      feeHeadId: target.feeHeadId ? String(target.feeHeadId) : 'all',
      note: target.note ?? '',
    })
  }
  if (key === null && formFor !== null) setFormFor(null)
  const [saving, setSaving] = useState(false)
  if (!target || !form) return null

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const value = Number(form.value)
  const invalid = !form.student || !(value > 0) || (form.mode === 'percent' && value > 100)

  const submit = async (e) => {
    e.preventDefault()
    if (invalid) return
    setSaving(true)
    const body = {
      kind: form.kind, mode: form.mode, value,
      feeHeadId: form.feeHeadId === 'all' ? null : Number(form.feeHeadId),
      note: form.note.trim() || null,
    }
    const result = isNew
      ? await createConcessionService(campusId, { ...body, sessionId, enrollmentId: form.student.enrollmentId })
      : await updateConcessionService(campusId, target.id, body)
    setSaving(false)
    if (!result.success) { toast.error(result.message); return }
    toast.success('Concession saved: it applies to challans generated from now on')
    onClose()
    onSaved?.()
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{isNew ? 'Add concession' : 'Edit concession'}</DialogTitle>
            <DialogDescription>Applies to challans generated after you save; challans already made are not changed.</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label>Student</Label>
            {form.student ? (
              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm">
                <span><b>{form.student.student?.fullName}</b> <span className="font-mono text-xs text-muted-foreground">{form.student.student?.grNo}</span></span>
                {isNew && <Button type="button" size="xs" variant="ghost" onClick={() => set({ student: null })}>Change</Button>}
              </div>
            ) : (
              <StudentSearch campusId={campusId} sessionId={sessionId} onPick={(s) => set({ student: s })} compact autoFocus />
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Kind</Label>
              <Select value={form.kind} onValueChange={(v) => set({ kind: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => kindLabel(v)}</SelectValue></SelectTrigger>
                <SelectContent>{CONCESSION_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>On</Label>
              <Select value={form.feeHeadId} onValueChange={(v) => set({ feeHeadId: v })}>
                <SelectTrigger className="w-full">
                  <SelectValue>{(v) => (v === 'all' ? 'All monthly fees' : heads.find((h) => String(h.id) === v)?.name ?? 'Fee head')}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All monthly fees (tuition etc.)</SelectItem>
                  {heads.map((h) => <SelectItem key={h.id} value={String(h.id)}>{h.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={form.mode} onValueChange={(v) => set({ mode: v })}>
                <SelectTrigger className="w-full"><SelectValue>{(v) => (v === 'percent' ? 'Percentage (%)' : 'Fixed amount (Rs)')}</SelectValue></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percent">Percentage (%)</SelectItem>
                  <SelectItem value="fixed">Fixed amount (Rs)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="conc-value">{form.mode === 'percent' ? 'Percent off' : 'Rupees off each month'}</Label>
              <Input id="conc-value" type="number" min="1" max={form.mode === 'percent' ? 100 : undefined} step="any"
                value={form.value} onChange={(e) => set({ value: e.target.value })} />
              {form.mode === 'percent' && value > 100 && <p className="text-xs text-destructive">At most 100%.</p>}
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="conc-note">Note (optional)</Label>
              <Input id="conc-note" value={form.note} maxLength={255} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. brother in 7th EAGLE" />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="submit" disabled={saving || invalid}>{saving ? 'Saving…' : 'Save'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
